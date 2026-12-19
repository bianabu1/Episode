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

describe('executive overview route', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let orgId: string;
  let accountId: string;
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

  const overviewUrl = () => `/organizations/${orgId}/overview`;
  const assetsUrl = () => `/organizations/${orgId}/assets`;

  const uploadAsset = async (title: string): Promise<{ assetId: string; versionId: string }> => {
    const res = await app.inject({
      method: 'POST',
      url: assetsUrl(),
      headers: { cookie: creatorCookie },
      payload: { title, contentBase64: PNG.toString('base64') },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json<{ assetId: string; versionId: string }>();
    return { assetId: body.assetId, versionId: body.versionId };
  };

  const decide = async (assetId: string, versionId: string, decision: 'approved' | 'revision_requested') => {
    const res = await app.inject({
      method: 'POST',
      url: `${assetsUrl()}/${assetId}/versions/${versionId}/decisions`,
      headers: { cookie: approverCookie },
      payload: { decision },
    });
    expect(res.statusCode).toBe(201);
  };

  const insertCampaign = async (status: string, index: number) => {
    const brief = await db.query<{ id: string }>(
      `INSERT INTO briefs (org_id, account_id, submitted_by, submitted_from, title, original_text, content_language)
       VALUES ($1, $2, $3, 'agency', $4, 'Brief text', 'en') RETURNING id`,
      [orgId, accountId, creatorId, `Brief ${index}`],
    );
    await db.query(
      `INSERT INTO campaigns (org_id, account_id, brief_id, title, content_language, created_by, status)
       VALUES ($1, $2, $3, $4, 'en', $5, $6)`,
      [orgId, accountId, brief.rows[0]!.id, `Campaign ${index}`, creatorId, status],
    );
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
    accountId = (
      await db.query<{ id: string }>(
        "INSERT INTO client_accounts (org_id, name, created_by) VALUES ($1, 'Acme', $2) RETURNING id",
        [orgId, creatorId],
      )
    ).rows[0]!.id;
    creatorCookie = await cookieFor(creatorId);
    approverCookie = await cookieFor(approver);
    viewerCookie = await cookieFor(viewer);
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

  it('returns zero-filled counts for an empty organization', async () => {
    const res = await app.inject({ method: 'GET', url: overviewUrl(), headers: { cookie: creatorCookie } });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      campaigns: { draft: 0, in_review: 0, approved: 0, active: 0, paused: 0, completed: 0 },
      assets: { awaitingReview: 0, needsRevision: 0, approved: 0 },
      unreadNotifications: 0,
    });
  });

  it('counts campaigns by status and assets by latest review state', async () => {
    await insertCampaign('draft', 1);
    await insertCampaign('active', 2);
    await insertCampaign('active', 3);
    const pending = await uploadAsset('Pending');
    const revise = await uploadAsset('Revise');
    const done = await uploadAsset('Done');
    await decide(revise.assetId, revise.versionId, 'revision_requested');
    await decide(done.assetId, done.versionId, 'approved');
    expect(pending.versionId).toBeTruthy();

    const res = await app.inject({ method: 'GET', url: overviewUrl(), headers: { cookie: creatorCookie } });

    expect(res.json()).toMatchObject({
      campaigns: { draft: 1, in_review: 0, approved: 0, active: 2, paused: 0, completed: 0 },
      assets: { awaitingReview: 1, needsRevision: 1, approved: 1 },
    });
  });

  it('counts unread notifications for the caller only', async () => {
    const pending = await uploadAsset('Pending');
    await app.inject({
      method: 'POST',
      url: `${assetsUrl()}/${pending.assetId}/versions/${pending.versionId}/decisions`,
      headers: { cookie: approverCookie },
      payload: { decision: 'approved' },
    });

    const creator = await app.inject({ method: 'GET', url: overviewUrl(), headers: { cookie: creatorCookie } });
    const approver = await app.inject({ method: 'GET', url: overviewUrl(), headers: { cookie: approverCookie } });

    expect(creator.json<{ unreadNotifications: number }>().unreadNotifications).toBe(1);
    expect(approver.json<{ unreadNotifications: number }>().unreadNotifications).toBe(0);
  });

  it('hides the overview from client viewers', async () => {
    const res = await app.inject({ method: 'GET', url: overviewUrl(), headers: { cookie: viewerCookie } });

    expect(res.statusCode).toBe(404);
  });

  it('hides the overview from users outside the organization', async () => {
    const res = await app.inject({ method: 'GET', url: overviewUrl(), headers: { cookie: outsiderCookie } });

    expect(res.statusCode).toBe(404);
  });

  it('requires a session', async () => {
    const res = await app.inject({ method: 'GET', url: overviewUrl() });

    expect(res.statusCode).toBe(401);
  });
});
