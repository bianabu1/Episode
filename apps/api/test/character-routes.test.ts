import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryAssetStorage, type AssetScanner } from '../src/assets/asset-storage.ts';
import { buildServer } from '../src/server.ts';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);
const PDF = Buffer.from('%PDF-1.4 not an image');
const clean: AssetScanner = { scan: async () => 'clean' };

describe('character routes', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let orgId: string;
  let otherOrgId: string;
  let creatorCookie: string;
  let outsiderCookie: string;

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

  const charactersUrl = () => `/organizations/${orgId}/characters`;
  const assetsUrl = (inOrg = orgId) => `/organizations/${inOrg}/assets`;

  const uploadAsset = (cookie: string, bytes: Buffer, inOrg = orgId) =>
    app.inject({
      method: 'POST',
      url: assetsUrl(inOrg),
      headers: { cookie },
      payload: { title: 'Ref', contentBase64: bytes.toString('base64') },
    });

  const createProfile = (cookie: string, overrides: Record<string, unknown> = {}) =>
    app.inject({
      method: 'POST',
      url: charactersUrl(),
      headers: { cookie },
      payload: { name: 'Mira', series: 'Season 1', referenceAssetIds: [], ...overrides },
    });

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (
      await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id")
    ).rows[0]!.id;
    otherOrgId = (
      await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-b', 'B') RETURNING id")
    ).rows[0]!.id;
    const creator = await insertUser('creative@example.com');
    const outsider = await insertUser('outsider@example.com');
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'creative_manager')", [
      orgId,
      creator,
    ]);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [
      otherOrgId,
      outsider,
    ]);
    creatorCookie = await cookieFor(creator);
    outsiderCookie = await cookieFor(outsider);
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

  it('creates a profile at version 1 and lists it', async () => {
    const created = await createProfile(creatorCookie);
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ version: 1 });

    const list = await app.inject({ method: 'GET', url: charactersUrl(), headers: { cookie: creatorCookie } });
    expect(list.statusCode).toBe(200);
    expect(list.json<{ profiles: { name: string; currentVersion: number }[] }>().profiles).toEqual([
      expect.objectContaining({ name: 'Mira', currentVersion: 1 }),
    ]);
  });

  it('keeps the version a scene used even after the profile changes', async () => {
    const { profileId } = (await createProfile(creatorCookie)).json<{ profileId: string }>();
    const use = await app.inject({
      method: 'POST',
      url: `${charactersUrl()}/${profileId}/uses`,
      headers: { cookie: creatorCookie },
      payload: { profileVersion: 1, context: 'Scene 3' },
    });
    expect(use.statusCode).toBe(201);

    const next = await app.inject({
      method: 'POST',
      url: `${charactersUrl()}/${profileId}/versions`,
      headers: { cookie: creatorCookie },
      payload: { expectedVersion: 1, description: 'New coat', outfits: [] },
    });
    expect(next.statusCode).toBe(201);
    expect(next.json()).toEqual({ version: 2 });

    const uses = await app.inject({
      method: 'GET',
      url: `${charactersUrl()}/${profileId}/uses`,
      headers: { cookie: creatorCookie },
    });
    expect(uses.json<{ uses: { profileVersion: number; context: string }[] }>().uses).toEqual([
      expect.objectContaining({ profileVersion: 1, context: 'Scene 3' }),
    ]);
  });

  it('rejects a version edit made from a stale expectedVersion', async () => {
    const { profileId } = (await createProfile(creatorCookie)).json<{ profileId: string }>();
    const stale = await app.inject({
      method: 'POST',
      url: `${charactersUrl()}/${profileId}/versions`,
      headers: { cookie: creatorCookie },
      payload: { expectedVersion: 5, description: 'Stale' },
    });
    expect(stale.statusCode).toBe(409);
  });

  it('rejects a reference that is not an image, is archived, or belongs to another organization', async () => {
    const pdf = (await uploadAsset(creatorCookie, PDF)).json<{ assetId: string }>();
    const archivedImage = (await uploadAsset(creatorCookie, PNG)).json<{ assetId: string }>();
    await app.inject({
      method: 'POST',
      url: `${assetsUrl()}/${archivedImage.assetId}/archive`,
      headers: { cookie: creatorCookie },
    });
    const foreign = (await uploadAsset(outsiderCookie, PNG, otherOrgId)).json<{ assetId: string }>();

    for (const assetId of [pdf.assetId, archivedImage.assetId, foreign.assetId]) {
      const res = await createProfile(creatorCookie, { referenceAssetIds: [assetId] });
      expect(res.statusCode).toBe(422);
    }
  });

  it('accepts an active image as a reference', async () => {
    const image = (await uploadAsset(creatorCookie, PNG)).json<{ assetId: string }>();
    const res = await createProfile(creatorCookie, { referenceAssetIds: [image.assetId] });
    expect(res.statusCode).toBe(201);
  });

  it('hides profiles from non-members on reads and refuses writes', async () => {
    const { profileId } = (await createProfile(creatorCookie)).json<{ profileId: string }>();

    const read = await app.inject({
      method: 'GET',
      url: `${charactersUrl()}/${profileId}/versions`,
      headers: { cookie: outsiderCookie },
    });
    expect(read.statusCode).toBe(404);

    const write = await createProfile(outsiderCookie);
    expect(write.statusCode).toBe(403);
  });

  it('returns 404 when recording a use of a version that does not exist', async () => {
    const { profileId } = (await createProfile(creatorCookie)).json<{ profileId: string }>();
    const res = await app.inject({
      method: 'POST',
      url: `${charactersUrl()}/${profileId}/uses`,
      headers: { cookie: creatorCookie },
      payload: { profileVersion: 9, context: 'Scene 1' },
    });
    expect(res.statusCode).toBe(404);
  });
});
