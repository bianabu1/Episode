import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryAssetStorage } from '../src/assets/asset-storage.ts';
import { buildServer } from '../src/server.ts';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);
const MOOD_FIELDS = [
  { key: 'palette', label: 'Palette', type: 'text', required: true, maxLength: 40 },
  { key: 'tone', label: 'Tone', type: 'select', required: false, options: ['warm', 'cool'] },
];

describe('asset type registry', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let orgId: string;
  let otherOrgId: string;
  let creatorCookie: string;
  let viewerCookie: string;
  let outsiderCookie: string;

  const insertUser = async (email: string): Promise<string> =>
    (
      await db.query<{ id: string }>(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
        [email, 'x']
      )
    ).rows[0]!.id;

  const cookieFor = async (userId: string): Promise<string> => {
    const raw = randomBytes(32).toString('hex');
    await db.query(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [hashToken(raw), userId]
    );
    return `episode_session=${raw}`;
  };

  const base = () => `/organizations/${orgId}/assets`;

  const upload = (cookie: string, overrides: Record<string, unknown> = {}) =>
    app.inject({
      method: 'POST',
      url: base(),
      headers: { cookie },
      payload: { title: 'Board', contentBase64: PNG.toString('base64'), ...overrides },
    });

  const createdId = async (overrides: Record<string, unknown> = {}) => {
    const res = await upload(creatorCookie, overrides);
    expect(res.statusCode).toBe(201);
    return res.json<{ assetId: string }>().assetId;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (
      await db.query<{ id: string }>(
        "INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id"
      )
    ).rows[0]!.id;
    otherOrgId = (
      await db.query<{ id: string }>(
        "INSERT INTO organizations (slug, name) VALUES ('agency-b', 'B') RETURNING id"
      )
    ).rows[0]!.id;
    const creator = await insertUser('creative@example.com');
    const viewer = await insertUser('viewer@example.com');
    const outsider = await insertUser('outsider@example.com');
    await db.query(
      `INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'creative_manager'), ($1, $3, 'client_viewer')`,
      [orgId, creator, viewer]
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [
      otherOrgId,
      outsider,
    ]);
    creatorCookie = await cookieFor(creator);
    viewerCookie = await cookieFor(viewer);
    outsiderCookie = await cookieFor(outsider);
    app = buildServer({
      config: loadConfig({ NODE_ENV: 'test' }),
      db,
      assetStorage: createMemoryAssetStorage(),
      assetScanner: { scan: async () => 'clean' },
    });
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('accepts a brand-new asset type added only as a registry row', async () => {
    await db.query(
      "INSERT INTO asset_types (key, label, category, fields) VALUES ('mood_board', 'Mood board', 'brand', $1)",
      [JSON.stringify(MOOD_FIELDS)]
    );
    const res = await upload(creatorCookie, { assetType: 'mood_board', metadata: { palette: 'sunset' } });
    expect(res.statusCode).toBe(201);
    const list = await app.inject({
      method: 'GET',
      url: `${base()}?type=mood_board`,
      headers: { cookie: creatorCookie },
    });
    expect(list.json<{ assets: { assetType: string; metadata: unknown }[] }>().assets).toEqual([
      expect.objectContaining({ assetType: 'mood_board', metadata: { palette: 'sunset' } }),
    ]);
  });

  it('lists the seeded registry types', async () => {
    const res = await app.inject({ method: 'GET', url: '/asset-types', headers: { cookie: creatorCookie } });
    const keys = res.json<{ assetTypes: { key: string }[] }>().assetTypes.map((type) => type.key);
    expect(keys).toEqual(expect.arrayContaining(['character', 'outfit', 'other']));
  });

  it('rejects unknown types and metadata that does not match the registry fields', async () => {
    const unknownType = await upload(creatorCookie, { assetType: 'spaceship' });
    expect(unknownType.statusCode).toBe(422);
    expect(unknownType.json<{ error: { code: string } }>().error.code).toBe('unknown_asset_type');

    const unknownField = await upload(creatorCookie, {
      assetType: 'character',
      metadata: { hairColour: 'red' },
    });
    expect(unknownField.statusCode).toBe(422);
    expect(unknownField.json<{ error: { code: string } }>().error.code).toBe('invalid_metadata');
  });

  it('filters the asset list by type and tag', async () => {
    await createdId({ assetType: 'character', metadata: { role: 'hero' }, tags: ['summer'] });
    await createdId({ assetType: 'product', metadata: { productName: 'Sun cream' }, tags: ['summer'] });
    const res = await app.inject({
      method: 'GET',
      url: `${base()}?type=character&tag=summer`,
      headers: { cookie: creatorCookie },
    });
    expect(res.json<{ assets: { assetType: string }[] }>().assets.map((asset) => asset.assetType)).toEqual([
      'character',
    ]);
  });

  it('rejects a malformed type filter with a client error instead of a server error', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `${base()}?type=${encodeURIComponent('Not A Key!')}`,
      headers: { cookie: creatorCookie },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('validation_failed');
  });

  it('accepts every relation the database allows and rejects the rest', async () => {
    const assetId = await createdId();
    const otherAssetId = await createdId();
    const link = (relation: string) =>
      app.inject({
        method: 'POST',
        url: `${base()}/${assetId}/relationships`,
        headers: { cookie: creatorCookie },
        payload: { toAssetId: otherAssetId, relation },
      });
    expect((await link('pairs_with')).statusCode).toBe(201);
    expect((await link('related_to')).statusCode).toBe(400);
  });

  it('measures metadata in UTF-8 bytes so multibyte values fail as a validation error', async () => {
    await db.query(
      "INSERT INTO asset_types (key, label, category, fields) VALUES ('wide_note', 'Wide note', 'brand', $1)",
      [JSON.stringify([{ key: 'body', label: 'Body', type: 'text', required: false, maxLength: 4096 }])]
    );
    const res = await upload(creatorCookie, {
      assetType: 'wide_note',
      metadata: { body: '€'.repeat(1400) },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('invalid_metadata');
  });

  it('rejects numbers the size check cannot measure exactly', async () => {
    await db.query(
      "INSERT INTO asset_types (key, label, category, fields) VALUES ('scored_note', 'Scored note', 'brand', $1)",
      [JSON.stringify([{ key: 'score', label: 'Score', type: 'number', required: false }])]
    );
    const res = await upload(creatorCookie, { assetType: 'scored_note', metadata: { score: 1e300 } });
    expect(res.statusCode).toBe(422);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('invalid_metadata');
  });

  it('refuses self-links and links across organizations', async () => {
    const assetId = await createdId();
    const selfLink = await app.inject({
      method: 'POST',
      url: `${base()}/${assetId}/relationships`,
      headers: { cookie: creatorCookie },
      payload: { toAssetId: assetId, relation: 'uses' },
    });
    expect(selfLink.statusCode).toBe(422);

    const spoofedSource = await app.inject({
      method: 'POST',
      url: `${base()}/${assetId}/relationships`,
      headers: { cookie: creatorCookie },
      payload: { fromAssetId: assetId, toAssetId: assetId, relation: 'uses' },
    });
    expect(spoofedSource.statusCode).toBe(400);

    const otherAssetId = await createdId();
    const outsiderLink = await app.inject({
      method: 'POST',
      url: `${base()}/${assetId}/relationships`,
      headers: { cookie: outsiderCookie },
      payload: { toAssetId: otherAssetId, relation: 'uses' },
    });
    expect(outsiderLink.statusCode).toBe(403);
  });

  it('records usage for creators and hides it from client viewers', async () => {
    const assetId = await createdId();
    const recorded = await app.inject({
      method: 'POST',
      url: `${base()}/${assetId}/usage`,
      headers: { cookie: creatorCookie },
      payload: { context: 'Campaign launch' },
    });
    expect(recorded.statusCode).toBe(201);

    const creatorView = await app.inject({
      method: 'GET',
      url: `${base()}/${assetId}/usage`,
      headers: { cookie: creatorCookie },
    });
    expect(creatorView.json<{ usage: { context: string }[] }>().usage.map((event) => event.context)).toEqual([
      'Campaign launch',
    ]);

    const viewerView = await app.inject({
      method: 'GET',
      url: `${base()}/${assetId}/usage`,
      headers: { cookie: viewerCookie },
    });
    expect(viewerView.statusCode).toBe(404);
  });
});
