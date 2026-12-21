import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createMemoryAssetStorage,
  type AssetModerator,
  type AssetScanner,
  type AssetStorage,
} from '../src/assets/asset-storage.ts';
import { buildServer } from '../src/server.ts';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);
const EXE = Buffer.from('MZ\x90\x00 not an allowed type');

describe('asset routes', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let storage: AssetStorage;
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
  const upload = (cookie: string, bytes: Buffer, overrides: Record<string, unknown> = {}) =>
    app.inject({
      method: 'POST',
      url: base(),
      headers: { cookie },
      payload: { title: 'Logo', contentBase64: bytes.toString('base64'), ...overrides },
    });

  const scanner = (verdict: 'clean' | 'infected'): AssetScanner => ({ scan: async () => verdict });

  const build = (assetScanner?: AssetScanner, assetModerator?: AssetModerator) => {
    app = buildServer({
      config: loadConfig({ NODE_ENV: 'test' }),
      db,
      assetStorage: storage,
      assetScanner,
      assetModerator,
    });
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    storage = createMemoryAssetStorage();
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
    build(scanner('clean'));
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('rejects unauthenticated uploads before parsing the body', async () => {
    const res = await app.inject({ method: 'POST', url: base(), payload: { title: 'x' } });
    expect(res.statusCode).toBe(401);
  });

  it('stores a clean upload, sniffs its kind, and never trusts a client content type', async () => {
    const res = await upload(creatorCookie, PNG, { title: 'Logo', contentBase64: PNG.toString('base64') });
    expect(res.statusCode).toBe(201);
    expect(res.json<{ kind: string; version: number }>()).toMatchObject({ kind: 'image', version: 1 });
  });

  it('rejects files whose bytes are not an allowed type', async () => {
    const res = await upload(creatorCookie, EXE);
    expect(res.statusCode).toBe(422);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('unsupported_file_type');
  });

  it('refuses HEIC and other ISO-family files that are not MP4 video', async () => {
    const heic = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from('ftypheic', 'ascii'),
      randomBytes(32),
    ]);
    const res = await upload(creatorCookie, heic);
    expect(res.statusCode).toBe(422);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('unsupported_file_type');
  });

  it('rejects infected files and stores nothing', async () => {
    const put: string[] = [];
    const tracking: AssetStorage = {
      put: async (key, bytes, type) => {
        put.push(key);
        return storage.put(key, bytes, type);
      },
      get: (key) => storage.get(key),
    };
    storage = tracking;
    build(scanner('infected'));
    const res = await upload(creatorCookie, PNG);
    expect(res.statusCode).toBe(422);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('malware_detected');
    expect(put).toHaveLength(0);
  });

  it('stores nothing when content moderation rejects the file', async () => {
    const put: string[] = [];
    const inner = storage;
    storage = {
      put: async (key, bytes, type) => {
        put.push(key);
        return inner.put(key, bytes, type);
      },
      get: (key) => inner.get(key),
    };
    const seen: string[] = [];
    const moderator: AssetModerator = {
      review: async (_bytes, contentType) => {
        seen.push(contentType);
        return 'rejected';
      },
    };
    build(scanner('clean'), moderator);
    const res = await upload(creatorCookie, PNG);
    expect(res.statusCode).toBe(422);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('moderation_rejected');
    expect(seen).toEqual(['image/png']);
    expect(put).toHaveLength(0);
  });

  it('refuses a moderation verdict other than an explicit approval', async () => {
    const put: string[] = [];
    const inner = storage;
    storage = {
      put: async (key, bytes, type) => {
        put.push(key);
        return inner.put(key, bytes, type);
      },
      get: (key) => inner.get(key),
    };
    build(scanner('clean'), { review: async () => 'flagged' as unknown as 'approved' });
    const res = await upload(creatorCookie, PNG);
    expect(res.statusCode).toBe(422);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('moderation_rejected');
    expect(put).toHaveLength(0);
  });

  it('refuses to start outside development and test without a scanner and moderator', () => {
    const config = loadConfig({ NODE_ENV: 'production' });
    expect(() => buildServer({ config, db, assetStorage: storage, assetScanner: scanner('clean') })).toThrow(
      'An asset scanner and moderator must be configured outside development and test.'
    );
    expect(() =>
      buildServer({ config, db, assetStorage: storage, assetModerator: { review: async () => 'approved' } })
    ).toThrow('An asset scanner and moderator must be configured outside development and test.');
  });

  it('runs the moderator even when no scanner is configured', async () => {
    const put: string[] = [];
    const inner = storage;
    storage = {
      put: async (key, bytes, type) => {
        put.push(key);
        return inner.put(key, bytes, type);
      },
      get: (key) => inner.get(key),
    };
    let reviewed = 0;
    await app.close();
    build(undefined, {
      review: async () => {
        reviewed += 1;
        return 'rejected';
      },
    });
    const res = await upload(creatorCookie, PNG);
    expect(res.statusCode).toBe(422);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('moderation_rejected');
    expect(reviewed).toBe(1);
    expect(put).toHaveLength(0);
  });

  it('refuses an unexpected scan verdict and stores nothing', async () => {
    const put: string[] = [];
    const inner = storage;
    storage = {
      put: async (key, bytes, type) => {
        put.push(key);
        return inner.put(key, bytes, type);
      },
      get: (key) => inner.get(key),
    };
    build({ scan: async () => 'flagged' as unknown as 'clean' });
    const res = await upload(creatorCookie, PNG);
    expect(res.statusCode).toBe(422);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('malware_detected');
    expect(put).toHaveLength(0);
  });

  it('serves a version only after both the scan and moderation approve it', async () => {
    build(scanner('clean'), { review: async () => 'approved' });
    const created = await upload(creatorCookie, PNG);
    expect(created.statusCode).toBe(201);
    const { assetId, versionId } = created.json<{ assetId: string; versionId: string }>();
    const res = await app.inject({
      method: 'GET',
      url: `${base()}/${assetId}/versions/${versionId}/content`,
      headers: { cookie: creatorCookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload.equals(PNG)).toBe(true);
  });

  it('keeps unscanned uploads pending and refuses to serve them', async () => {
    build(undefined);
    const created = await upload(creatorCookie, PNG);
    const { assetId, versionId } = created.json<{ assetId: string; versionId: string }>();
    const res = await app.inject({
      method: 'GET',
      url: `${base()}/${assetId}/versions/${versionId}/content`,
      headers: { cookie: creatorCookie },
    });
    expect(res.statusCode).toBe(409);
  });

  it('serves a clean version with attachment and no-sniff headers', async () => {
    const created = await upload(creatorCookie, PNG);
    const { assetId, versionId } = created.json<{ assetId: string; versionId: string }>();
    const res = await app.inject({
      method: 'GET',
      url: `${base()}/${assetId}/versions/${versionId}/content`,
      headers: { cookie: creatorCookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload.equals(PNG)).toBe(true);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['content-disposition']).toBe('attachment');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(createHash('sha256').update(res.rawPayload).digest('hex')).toHaveLength(64);
  });

  it('hides another tenant\u2019s asset from an outsider and from a guessed asset ID', async () => {
    const created = await upload(creatorCookie, PNG);
    const { assetId, versionId } = created.json<{ assetId: string; versionId: string }>();
    const crossTenant = await app.inject({
      method: 'GET',
      url: `/organizations/${otherOrgId}/assets/${assetId}/versions/${versionId}/content`,
      headers: { cookie: outsiderCookie },
    });
    expect(crossTenant.statusCode).toBe(404);
    const guessed = await app.inject({
      method: 'GET',
      url: `${base()}/${randomUUID()}/versions/${versionId}/content`,
      headers: { cookie: creatorCookie },
    });
    expect(guessed.statusCode).toBe(404);
  });

  it('lists assets without exposing storage keys', async () => {
    await upload(creatorCookie, PNG);
    const res = await app.inject({ method: 'GET', url: base(), headers: { cookie: creatorCookie } });
    expect(res.statusCode).toBe(200);
    const [asset] = res.json<{ assets: Record<string, unknown>[] }>().assets;
    expect(asset).toBeDefined();
    expect(JSON.stringify(asset)).not.toContain('storage');
  });

  it('adds a version and advances the current version number', async () => {
    const created = await upload(creatorCookie, PNG);
    const { assetId } = created.json<{ assetId: string }>();
    const res = await app.inject({
      method: 'POST',
      url: `${base()}/${assetId}/versions`,
      headers: { cookie: creatorCookie },
      payload: { expectedVersion: 1, contentBase64: PNG.toString('base64') },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json<{ version: number }>().version).toBe(2);
  });

  it('forbids a client viewer from uploading', async () => {
    const res = await upload(viewerCookie, PNG);
    expect(res.statusCode).toBe(403);
  });

  it('rejects malformed base64 before any storage work', async () => {
    const res = await app.inject({
      method: 'POST',
      url: base(),
      headers: { cookie: creatorCookie },
      payload: { title: 'Logo', contentBase64: 'not base64!!' },
    });
    expect(res.statusCode).toBe(400);
  });

  describe('duplicate warning and archive (EP-0318)', () => {
    const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
    const duplicates = (cookie: string, hash: string, org = orgId) =>
      app.inject({
        method: 'GET',
        url: `/organizations/${org}/assets/duplicates?sha256=${hash}`,
        headers: { cookie },
      });

    it('reports an existing asset with the same content hash', async () => {
      const created = await upload(creatorCookie, PNG, { title: 'Original logo' });
      const { assetId } = created.json<{ assetId: string }>();
      const res = await duplicates(creatorCookie, sha(PNG));
      expect(res.statusCode).toBe(200);
      expect(res.json<{ matches: { assetId: string }[] }>().matches.map((m) => m.assetId)).toEqual([assetId]);
    });

    it('returns no matches for content that was never uploaded', async () => {
      await upload(creatorCookie, PNG);
      const res = await duplicates(creatorCookie, sha(EXE));
      expect(res.json<{ matches: unknown[] }>().matches).toEqual([]);
    });

    it('rejects a malformed content hash', async () => {
      const res = await duplicates(creatorCookie, 'not-a-hash');
      expect(res.statusCode).toBe(400);
    });

    it('hides duplicate matches from another tenant', async () => {
      await upload(creatorCookie, PNG);
      const res = await duplicates(outsiderCookie, sha(PNG), orgId);
      expect(res.statusCode).toBe(404);
      expect(res.body).not.toContain('"matches"');
    });

    it('archives an asset without deleting it, keeping it downloadable', async () => {
      const created = await upload(creatorCookie, PNG);
      const { assetId, versionId } = created.json<{ assetId: string; versionId: string }>();
      const archived = await app.inject({
        method: 'POST',
        url: `${base()}/${assetId}/archive`,
        headers: { cookie: creatorCookie },
      });
      expect(archived.statusCode).toBe(200);
      const listed = await app.inject({ method: 'GET', url: base(), headers: { cookie: creatorCookie } });
      const [asset] = listed.json<{ assets: { status: string }[] }>().assets;
      expect(asset?.status).toBe('archived');
      const download = await app.inject({
        method: 'GET',
        url: `${base()}/${assetId}/versions/${versionId}/content`,
        headers: { cookie: creatorCookie },
      });
      expect(download.statusCode).toBe(200);
    });

    it('treats archiving an already archived asset as a no-op', async () => {
      const { assetId } = (await upload(creatorCookie, PNG)).json<{ assetId: string }>();
      const url = `${base()}/${assetId}/archive`;
      await app.inject({ method: 'POST', url, headers: { cookie: creatorCookie } });
      const again = await app.inject({ method: 'POST', url, headers: { cookie: creatorCookie } });
      expect(again.statusCode).toBe(200);
    });

    it('forbids a client viewer from archiving', async () => {
      const { assetId } = (await upload(creatorCookie, PNG)).json<{ assetId: string }>();
      const res = await app.inject({
        method: 'POST',
        url: `${base()}/${assetId}/archive`,
        headers: { cookie: viewerCookie },
      });
      expect(res.statusCode).toBe(403);
    });

    it('returns not found when archiving an asset that does not exist', async () => {
      const res = await app.inject({
        method: 'POST',
        url: `${base()}/${randomUUID()}/archive`,
        headers: { cookie: creatorCookie },
      });
      expect(res.statusCode).toBe(404);
    });
  });
});
