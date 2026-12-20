import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryAssetStorage, type AssetScanner } from '../src/assets/asset-storage.ts';
import { resolveReferences, type SceneReferenceInput } from '../src/scenes/reference-resolver.ts';
import { buildServer } from '../src/server.ts';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);
const PDF = Buffer.from('%PDF-1.4 not an image');
const clean: AssetScanner = { scan: async () => 'clean' };

describe('resolveReferences', () => {
  const ref = (over: Partial<SceneReferenceInput>): SceneReferenceInput => ({
    position: 1,
    role: 'style',
    required: false,
    override: false,
    slot: '',
    available: true,
    ...over,
  });

  it('drops optional references that exceed the provider limit and keeps required ones', () => {
    const result = resolveReferences(
      [
        ref({ position: 1, role: 'scene_specific', required: true, slot: 'a' }),
        ref({ position: 2, role: 'style', slot: 'b' }),
        ref({ position: 3, role: 'object', slot: 'c' }),
      ],
      2
    );
    expect(result.status).toBe('ready');
    expect(result.order).toEqual([1, 2]);
    expect(result.decisions.find((item) => item.position === 3)?.action).toBe('drop');
  });
});

describe('scene reference routes', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let orgId: string;
  let creatorCookie: string;

  const insertUser = async (email: string): Promise<string> =>
    (
      await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [
        email,
        'x',
      ])
    ).rows[0]!.id;

  const cookieFor = async (userId: string): Promise<string> => {
    const raw = randomBytes(32).toString('hex');
    await db.query(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [hashToken(raw), userId]
    );
    return `episode_session=${raw}`;
  };

  const assetsUrl = () => `/organizations/${orgId}/assets`;
  const scenesUrl = () => `/organizations/${orgId}/scenes`;

  const uploadAsset = (bytes: Buffer) =>
    app.inject({
      method: 'POST',
      url: assetsUrl(),
      headers: { cookie: creatorCookie },
      payload: { title: 'Ref', contentBase64: bytes.toString('base64') },
    });

  const newScene = async (): Promise<string> => {
    const res = await app.inject({
      method: 'POST',
      url: scenesUrl(),
      headers: { cookie: creatorCookie },
      payload: { title: 'Scene 1' },
    });
    expect(res.statusCode).toBe(201);
    return res.json<{ sceneId: string }>().sceneId;
  };

  const setRefs = (sceneId: string, expectedVersion: number, items: unknown[]) =>
    app.inject({
      method: 'PUT',
      url: `${scenesUrl()}/${sceneId}/references`,
      headers: { cookie: creatorCookie },
      payload: { expectedVersion, items },
    });

  const resolve = (sceneId: string, payload: Record<string, unknown> = {}) =>
    app.inject({
      method: 'POST',
      url: `${scenesUrl()}/${sceneId}/resolve`,
      headers: { cookie: creatorCookie },
      payload,
    });

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (
      await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id")
    ).rows[0]!.id;
    const creator = await insertUser('creative@example.com');
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'creative_manager')", [
      orgId,
      creator,
    ]);
    creatorCookie = await cookieFor(creator);
    app = buildServer({
      config: loadConfig({ NODE_ENV: 'test' }),
      db,
      assetStorage: createMemoryAssetStorage(),
      assetScanner: clean,
    });
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('keeps the real version when a scene is cleared to zero references', async () => {
    const sceneId = await newScene();
    const set = await setRefs(sceneId, 1, []);
    expect(set.json()).toEqual({ referencesVersion: 2 });

    const list = await app.inject({
      method: 'GET',
      url: `${scenesUrl()}/${sceneId}/references`,
      headers: { cookie: creatorCookie },
    });
    expect(list.json()).toEqual({ referencesVersion: 2, references: [] });
  });

  it('rejects a write made from a stale expectedVersion', async () => {
    const sceneId = await newScene();
    expect((await setRefs(sceneId, 1, [])).statusCode).toBe(200);
    expect((await setRefs(sceneId, 1, [])).statusCode).toBe(409);
  });

  it('rejects a reference that is not a clean image in this organization', async () => {
    const pdf = (await uploadAsset(PDF)).json<{ assetId: string }>();
    const sceneId = await newScene();
    const res = await setRefs(sceneId, 1, [
      { role: 'environment', required: false, override: false, slot: '', assetId: pdf.assetId },
    ]);
    expect(res.statusCode).toBe(422);
  });

  it('returns 404 for an unknown scene id', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `${scenesUrl()}/00000000-0000-4000-8000-000000000000/references`,
      headers: { cookie: creatorCookie },
    });
    expect(res.statusCode).toBe(404);
  });

  it('blocks resolution when a required reference is no longer available', async () => {
    const image = (await uploadAsset(PNG)).json<{ assetId: string }>();
    const sceneId = await newScene();
    await setRefs(sceneId, 1, [
      { role: 'scene_specific', required: true, override: false, slot: '', assetId: image.assetId },
    ]);
    await app.inject({ method: 'POST', url: `${assetsUrl()}/${image.assetId}/archive`, headers: { cookie: creatorCookie } });

    const res = await resolve(sceneId);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ status: 'blocked', order: [] });
  });

  it('asks the customer to choose when two references fight for the same slot without an override', async () => {
    const first = (await uploadAsset(PNG)).json<{ assetId: string }>();
    const second = (await uploadAsset(PNG)).json<{ assetId: string }>();
    const sceneId = await newScene();
    await setRefs(sceneId, 1, [
      { role: 'environment', required: false, override: false, slot: 'cafe', assetId: first.assetId },
      { role: 'environment', required: false, override: false, slot: 'cafe', assetId: second.assetId },
    ]);

    const res = await resolve(sceneId);
    expect(res.json()).toMatchObject({ status: 'needs_customer_choice', order: [] });
  });

  it('lets an override win a conflict and sends the ordered list', async () => {
    const first = (await uploadAsset(PNG)).json<{ assetId: string }>();
    const second = (await uploadAsset(PNG)).json<{ assetId: string }>();
    const sceneId = await newScene();
    await setRefs(sceneId, 1, [
      { role: 'environment', required: false, override: false, slot: 'cafe', assetId: first.assetId },
      { role: 'environment', required: false, override: true, slot: 'cafe', assetId: second.assetId },
    ]);

    const res = await resolve(sceneId);
    const body = res.json<{ status: string; order: number[]; referencesVersion: number }>();
    expect(body.status).toBe('ready');
    expect(body.order).toEqual([2]);
    expect(body.referencesVersion).toBe(2);
  });

  it('records each resolution and lists them newest first', async () => {
    const sceneId = await newScene();
    await resolve(sceneId);
    await resolve(sceneId, { providerLimit: 3 });

    const list = await app.inject({
      method: 'GET',
      url: `${scenesUrl()}/${sceneId}/resolutions`,
      headers: { cookie: creatorCookie },
    });
    const resolutions = list.json<{ resolutions: { providerLimit: number | null }[] }>().resolutions;
    expect(resolutions.map((item) => item.providerLimit)).toEqual([3, null]);
  });
});
