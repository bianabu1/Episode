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
const clean: AssetScanner = { scan: async () => 'clean' };

describe('asset review routes', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let orgId: string;
  let creatorId: string;
  let creatorCookie: string;
  let approverCookie: string;
  let viewerCookie: string;
  let outsiderCookie: string;

  const insertUser = async (email: string): Promise<string> =>
    (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  const cookieFor = async (userId: string): Promise<string> => {
    const raw = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [
      hashToken(raw),
      userId,
    ]);
    return `episode_session=${raw}`;
  };

  const assetsUrl = () => `/organizations/${orgId}/assets`;

  // Uploads a version. v1 is created; later versions use the expectedVersion contract.
  async function uploadVersion(assetId: string | null, expectedVersion: number): Promise<{ assetId: string; versionId: string; version: number }> {
    const payload = { title: 'Hero', contentBase64: PNG.toString('base64') };
    const res =
      assetId === null
        ? await app.inject({ method: 'POST', url: assetsUrl(), headers: { cookie: creatorCookie }, payload })
        : await app.inject({
            method: 'POST',
            url: `${assetsUrl()}/${assetId}/versions`,
            headers: { cookie: creatorCookie },
            payload: { expectedVersion, contentBase64: payload.contentBase64 },
          });
    expect(res.statusCode).toBe(201);
    const body = res.json<{ assetId?: string; versionId: string; version: number }>();
    return { assetId: body.assetId ?? assetId!, versionId: body.versionId, version: body.version };
  }

  const reviewUrl = (assetId: string, versionId: string, suffix = '') =>
    `${assetsUrl()}/${assetId}/versions/${versionId}${suffix}`;

  const build = (assetScanner?: AssetScanner) => {
    app = buildServer({
      config: loadConfig({ NODE_ENV: 'test' }),
      db,
      assetStorage: createMemoryAssetStorage(),
      assetScanner,
    });
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id")).rows[0]!.id;
    const otherOrgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-b', 'B') RETURNING id")).rows[0]!.id;
    creatorId = await insertUser('creative@example.com');
    const approver = await insertUser('approver@example.com');
    const viewer = await insertUser('viewer@example.com');
    const outsider = await insertUser('outsider@example.com');
    await db.query(
      `INSERT INTO memberships (org_id, user_id, role) VALUES
         ($1, $2, 'creative_manager'), ($1, $3, 'marketing_manager'), ($1, $4, 'client_viewer')`,
      [orgId, creatorId, approver, viewer],
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [otherOrgId, outsider]);
    creatorCookie = await cookieFor(creatorId);
    approverCookie = await cookieFor(approver);
    viewerCookie = await cookieFor(viewer);
    outsiderCookie = await cookieFor(outsider);
    build(clean);
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('binds an approval to the version it was given for', async () => {
    const v1 = await uploadVersion(null, 0);
    const v2 = await uploadVersion(v1.assetId, 1);
    const v3 = await uploadVersion(v1.assetId, 2);

    const approve = await app.inject({
      method: 'POST',
      url: reviewUrl(v1.assetId, v2.versionId, '/decisions'),
      headers: { cookie: approverCookie },
      payload: { decision: 'approved' },
    });
    expect(approve.statusCode).toBe(201);

    const approved = await app.inject({
      method: 'GET',
      url: reviewUrl(v1.assetId, v2.versionId, '/review'),
      headers: { cookie: approverCookie },
    });
    expect(approved.json<{ review: { latestDecision: string } }>().review.latestDecision).toBe('approved');

    const unapproved = await app.inject({
      method: 'GET',
      url: reviewUrl(v1.assetId, v3.versionId, '/review'),
      headers: { cookie: approverCookie },
    });
    expect(unapproved.json<{ review: { latestDecision: string | null } }>().review.latestDecision).toBeNull();
  });

  it('refuses approval by the uploader (four-eyes)', async () => {
    const v1 = await uploadVersion(null, 0);
    const res = await app.inject({
      method: 'POST',
      url: reviewUrl(v1.assetId, v1.versionId, '/decisions'),
      headers: { cookie: creatorCookie },
      payload: { decision: 'approved' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('refuses approval of a version that has not passed the scan', async () => {
    await app.close();
    build(undefined);
    const v1 = await uploadVersion(null, 0);
    const res = await app.inject({
      method: 'POST',
      url: reviewUrl(v1.assetId, v1.versionId, '/decisions'),
      headers: { cookie: approverCookie },
      payload: { decision: 'approved' },
    });
    expect(res.statusCode).toBe(409);
  });

  it('keeps review rows append-only, even for the database owner', async () => {
    const v1 = await uploadVersion(null, 0);
    await app.inject({
      method: 'POST',
      url: reviewUrl(v1.assetId, v1.versionId, '/decisions'),
      headers: { cookie: approverCookie },
      payload: { decision: 'revision_requested', note: 'Fix the logo' },
    });
    await expect(db.query("UPDATE asset_version_reviews SET note = 'changed'")).rejects.toThrow();
    await expect(db.query('DELETE FROM asset_version_reviews')).rejects.toThrow();
  });

  it('notifies the uploader, lets only the recipient read or mark it, and keeps the first read time', async () => {
    const v1 = await uploadVersion(null, 0);
    await app.inject({
      method: 'POST',
      url: reviewUrl(v1.assetId, v1.versionId, '/decisions'),
      headers: { cookie: approverCookie },
      payload: { decision: 'approved' },
    });

    const list = await app.inject({
      method: 'GET',
      url: `/organizations/${orgId}/notifications`,
      headers: { cookie: creatorCookie },
    });
    const notifications = list.json<{ notifications: Array<{ notificationId: string; readAt: string | null }> }>().notifications;
    expect(notifications).toHaveLength(1);
    const notificationId = notifications[0]!.notificationId;

    const approverList = await app.inject({
      method: 'GET',
      url: `/organizations/${orgId}/notifications`,
      headers: { cookie: approverCookie },
    });
    expect(approverList.json<{ notifications: unknown[] }>().notifications).toHaveLength(0);

    const stolen = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/notifications/${notificationId}/read`,
      headers: { cookie: approverCookie },
    });
    expect(stolen.statusCode).toBe(404);

    const first = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/notifications/${notificationId}/read`,
      headers: { cookie: creatorCookie },
    });
    expect(first.statusCode).toBe(200);
    const firstReadAt = first.json<{ readAt: string }>().readAt;
    expect(firstReadAt).toEqual(expect.any(String));

    const second = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/notifications/${notificationId}/read`,
      headers: { cookie: creatorCookie },
    });
    expect(second.json<{ readAt: string }>().readAt).toBe(firstReadAt);
  });

  it('hides review data from client viewers and outsiders', async () => {
    const v1 = await uploadVersion(null, 0);
    const viewerRead = await app.inject({
      method: 'GET',
      url: reviewUrl(v1.assetId, v1.versionId, '/review'),
      headers: { cookie: viewerCookie },
    });
    expect(viewerRead.statusCode).toBe(404);

    const outsiderComment = await app.inject({
      method: 'POST',
      url: reviewUrl(v1.assetId, v1.versionId, '/comments'),
      headers: { cookie: outsiderCookie },
      payload: { body: 'hello' },
    });
    expect(outsiderComment.statusCode).toBe(403);
  });
});
