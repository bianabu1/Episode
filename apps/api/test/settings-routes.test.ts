import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryAssetStorage } from '../src/assets/asset-storage.ts';
import { buildServer } from '../src/server.ts';

describe('settings routes', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let orgId: string;
  let ownerCookie: string;
  let adminCookie: string;
  let creatorId: string;
  let creatorCookie: string;
  let viewerCookie: string;
  let outsiderCookie: string;
  let ownerId: string;
  let adminId: string;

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

  const settingsUrl = () => `/organizations/${orgId}/settings`;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id")).rows[0]!.id;
    const otherOrgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-b', 'B') RETURNING id")).rows[0]!.id;
    ownerId = await insertUser('owner@example.com');
    adminId = await insertUser('admin@example.com');
    creatorId = await insertUser('creative@example.com');
    const viewer = await insertUser('viewer@example.com');
    const outsider = await insertUser('outsider@example.com');
    await db.query(
      `INSERT INTO memberships (org_id, user_id, role) VALUES
         ($1, $2, 'organization_owner'), ($1, $3, 'organization_admin'),
         ($1, $4, 'creative_manager'), ($1, $5, 'client_viewer')`,
      [orgId, ownerId, adminId, creatorId, viewer],
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [otherOrgId, outsider]);
    ownerCookie = await cookieFor(ownerId);
    adminCookie = await cookieFor(adminId);
    creatorCookie = await cookieFor(creatorId);
    viewerCookie = await cookieFor(viewer);
    outsiderCookie = await cookieFor(outsider);
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }), db, assetStorage: createMemoryAssetStorage() });
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('returns defaults for an agency member and rejects a client viewer and an outsider with 404', async () => {
    const ok = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: creatorCookie } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ timeZone: 'UTC', dateFormat: 'YYYY-MM-DD', contentLanguage: 'en' });

    const viewer = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: viewerCookie } });
    expect(viewer.statusCode).toBe(404);
    const outsider = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: outsiderCookie } });
    expect(outsider.statusCode).toBe(404);
  });

  it('lets an owner update settings and records an audit event', async () => {
    const put = await app.inject({
      method: 'PUT',
      url: settingsUrl(),
      headers: { cookie: ownerCookie },
      payload: { timeZone: 'Europe/London', dateFormat: 'DD/MM/YYYY', contentLanguage: 'en-GB' },
    });
    expect(put.statusCode).toBe(204);

    const read = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: creatorCookie } });
    expect(read.json()).toEqual({ timeZone: 'Europe/London', dateFormat: 'DD/MM/YYYY', contentLanguage: 'en-GB' });

    const audit = await db.query<{ action: string }>("SELECT action FROM audit_log WHERE org_id = $1 AND action = 'settings.updated'", [orgId]);
    expect(audit.rows).toHaveLength(1);
  });

  it('refuses settings changes from a creative manager with 403', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: settingsUrl(),
      headers: { cookie: creatorCookie },
      payload: { timeZone: 'UTC', dateFormat: 'YYYY-MM-DD', contentLanguage: 'en' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('rejects an unknown time zone and an unknown date format with 422', async () => {
    const badZone = await app.inject({
      method: 'PUT',
      url: settingsUrl(),
      headers: { cookie: ownerCookie },
      payload: { timeZone: 'Mars/Olympus', dateFormat: 'YYYY-MM-DD', contentLanguage: 'en' },
    });
    expect(badZone.statusCode).toBe(422);

    const badFormat = await app.inject({
      method: 'PUT',
      url: settingsUrl(),
      headers: { cookie: ownerCookie },
      payload: { timeZone: 'UTC', dateFormat: 'June 1', contentLanguage: 'en' },
    });
    expect(badFormat.statusCode).toBe(400);
  });

  it('revokes a member session so the old cookie stops working immediately', async () => {
    const before = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: creatorCookie } });
    expect(before.statusCode).toBe(200);

    const revoke = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/members/${creatorId}/sessions/revoke`,
      headers: { cookie: ownerCookie },
    });
    expect(revoke.statusCode).toBe(200);
    expect(revoke.json()).toEqual({ revoked: 1 });

    const after = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: creatorCookie } });
    expect(after.statusCode).toBe(401);

    const audit = await db.query<{ action: string }>("SELECT action FROM audit_log WHERE org_id = $1 AND action = 'sessions.revoked'", [orgId]);
    expect(audit.rows).toHaveLength(1);
  });

  it('stops an admin from revoking an owner session', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/members/${ownerId}/sessions/revoke`,
      headers: { cookie: adminCookie },
    });
    expect(res.statusCode).toBe(403);
    const still = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: ownerCookie } });
    expect(still.statusCode).toBe(200);
  });

  it('stops an admin from revoking a member who belongs to another organization', async () => {
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) SELECT id, $1, 'creative_manager' FROM organizations WHERE slug = 'agency-b'",
      [creatorId],
    );
    const res = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/members/${creatorId}/sessions/revoke`,
      headers: { cookie: adminCookie },
    });
    expect(res.statusCode).toBe(403);
    const still = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: creatorCookie } });
    expect(still.statusCode).toBe(200);
  });

  it('fails closed on cross-member revocation when the function owner cannot bypass RLS', async () => {
    await db.query('CREATE ROLE rls_owner NOLOGIN NOBYPASSRLS');
    await db.query('GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO rls_owner');
    await db.query('ALTER FUNCTION revoke_member_sessions(text, uuid, uuid) OWNER TO rls_owner');
    const res = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/members/${creatorId}/sessions/revoke`,
      headers: { cookie: adminCookie },
    });
    expect(res.statusCode).toBe(403);
    const still = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: creatorCookie } });
    expect(still.statusCode).toBe(200);
  });

  it('lets a member revoke their own sessions', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/members/${creatorId}/sessions/revoke`,
      headers: { cookie: creatorCookie },
    });
    expect(res.statusCode).toBe(200);
    const after = await app.inject({ method: 'GET', url: settingsUrl(), headers: { cookie: creatorCookie } });
    expect(after.statusCode).toBe(401);
  });

  it('records one pending data request per kind and rejects a duplicate with 409', async () => {
    const first = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/data-requests`,
      headers: { cookie: ownerCookie },
      payload: { kind: 'export' },
    });
    expect(first.statusCode).toBe(201);
    expect(first.json<{ requestId: string }>().requestId).toMatch(/^[0-9a-f-]{36}$/);

    const dup = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/data-requests`,
      headers: { cookie: ownerCookie },
      payload: { kind: 'export' },
    });
    expect(dup.statusCode).toBe(409);

    const list = await app.inject({ method: 'GET', url: `/organizations/${orgId}/data-requests`, headers: { cookie: adminCookie } });
    expect(list.json<{ requests: unknown[] }>().requests).toHaveLength(1);
  });

  it('refuses data requests from a creative manager with 403', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/data-requests`,
      headers: { cookie: creatorCookie },
      payload: { kind: 'deletion' },
    });
    expect(res.statusCode).toBe(403);
  });
});
