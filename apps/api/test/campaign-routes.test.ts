import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClientAccount } from '../src/briefs/briefs-store.ts';
import { buildServer } from '../src/server.ts';

describe('campaign routes', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let orgId: string;
  let otherOrgId: string;
  let accountId: string;
  let creatorCookie: string;
  let ownerCookie: string;
  let financeCookie: string;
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

  const campaignFields = (overrides: Record<string, unknown> = {}) => ({
    title: 'Spring launch',
    objective: 'Grow sign-ups',
    strategy: 'Lead with short-form video',
    platforms: ['instagram'],
    budgetCents: 500000,
    budgetCurrency: 'USD',
    startsOn: '2030-03-01',
    endsOn: '2030-03-31',
    contentLanguage: 'en-US',
    ...overrides,
  });
  const campaignBody = (overrides: Record<string, unknown> = {}) => ({ accountId, ...campaignFields(overrides) });

  const campaignsUrl = () => `/organizations/${orgId}/campaigns`;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id")).rows[0]!.id;
    otherOrgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-b', 'B') RETURNING id")).rows[0]!.id;
    const ownerUserId = await insertUser('owner@example.com');
    const creator = await insertUser('creative@example.com');
    const finance = await insertUser('finance@example.com');
    const outsider = await insertUser('outsider@example.com');
    await db.query(
      `INSERT INTO memberships (org_id, user_id, role) VALUES
         ($1, $2, 'organization_owner'), ($1, $3, 'creative_manager'), ($1, $4, 'finance_manager')`,
      [orgId, ownerUserId, creator, finance],
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [otherOrgId, outsider]);
    ownerCookie = await cookieFor(ownerUserId);
    creatorCookie = await cookieFor(creator);
    financeCookie = await cookieFor(finance);
    outsiderCookie = await cookieFor(outsider);
    accountId = await createClientAccount(db, { tokenHash: hashToken(ownerCookie.split('=')[1]!), orgId, name: 'Acme Retail' });
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }), db });
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('rejects requests without a session', async () => {
    const res = await app.inject({ method: 'GET', url: campaignsUrl() });
    expect(res.statusCode).toBe(401);
  });

  it('lists client accounts for agency members and hides them from outsiders', async () => {
    const accountsUrl = `/organizations/${orgId}/accounts`;
    const member = await app.inject({ method: 'GET', url: accountsUrl, headers: { cookie: creatorCookie } });
    expect(member.statusCode).toBe(200);
    expect(member.json<{ accounts: { accountId: string }[] }>().accounts.map((a) => a.accountId)).toEqual([accountId]);

    const outsider = await app.inject({ method: 'GET', url: accountsUrl, headers: { cookie: outsiderCookie } });
    expect(outsider.statusCode).toBe(404);
    expect(outsider.body).not.toContain(accountId);
  });

  it('creates, lists, reads, edits and transitions a campaign for a member', async () => {
    const created = await app.inject({ method: 'POST', url: campaignsUrl(), headers: { cookie: creatorCookie }, payload: campaignBody() });
    expect(created.statusCode).toBe(201);
    const { campaignId } = created.json<{ campaignId: string }>();

    const list = await app.inject({ method: 'GET', url: campaignsUrl(), headers: { cookie: creatorCookie } });
    expect(list.statusCode).toBe(200);
    expect(JSON.stringify(list.json())).toContain(campaignId);

    const read = await app.inject({ method: 'GET', url: `${campaignsUrl()}/${campaignId}`, headers: { cookie: creatorCookie } });
    expect(read.statusCode).toBe(200);
    expect(read.json()).toMatchObject({ campaignId, status: 'draft', version: 1 });

    const patched = await app.inject({
      method: 'PATCH',
      url: `${campaignsUrl()}/${campaignId}`,
      headers: { cookie: creatorCookie },
      payload: { ...campaignFields({ title: 'Spring launch v2' }), expectedVersion: 1 },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toEqual({ version: 2 });

    const submitted = await app.inject({
      method: 'POST',
      url: `${campaignsUrl()}/${campaignId}/transitions`,
      headers: { cookie: creatorCookie },
      payload: { expectedVersion: 2, to: 'in_review' },
    });
    expect(submitted.statusCode).toBe(200);
    expect(submitted.json()).toEqual({ version: 3 });
  });

  it('returns 400 for unknown body keys (strict schema)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: campaignsUrl(),
      headers: { cookie: creatorCookie },
      payload: { ...campaignBody(), status: 'active' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: { code: 'validation_failed' } });
  });

  it('hides campaigns from non-members on reads and returns 403 on writes', async () => {
    const created = await app.inject({ method: 'POST', url: campaignsUrl(), headers: { cookie: creatorCookie }, payload: campaignBody() });
    const { campaignId } = created.json<{ campaignId: string }>();

    const read = await app.inject({ method: 'GET', url: `${campaignsUrl()}/${campaignId}`, headers: { cookie: outsiderCookie } });
    expect(read.statusCode).toBe(404);

    const write = await app.inject({
      method: 'POST',
      url: `${campaignsUrl()}/${campaignId}/transitions`,
      headers: { cookie: outsiderCookie },
      payload: { expectedVersion: 1, to: 'in_review' },
    });
    expect(write.statusCode).toBe(403);
  });

  it('returns 404 for a malformed organization id', async () => {
    const res = await app.inject({ method: 'GET', url: '/organizations/not-a-uuid/campaigns', headers: { cookie: creatorCookie } });
    expect(res.statusCode).toBe(404);
  });

  it('returns 409 when the expected version is stale', async () => {
    const created = await app.inject({ method: 'POST', url: campaignsUrl(), headers: { cookie: creatorCookie }, payload: campaignBody() });
    const { campaignId } = created.json<{ campaignId: string }>();
    const res = await app.inject({
      method: 'PATCH',
      url: `${campaignsUrl()}/${campaignId}`,
      headers: { cookie: creatorCookie },
      payload: { ...campaignFields(), expectedVersion: 99 },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'version_conflict' } });
  });

  it('returns 422 for an invalid lifecycle transition', async () => {
    const created = await app.inject({ method: 'POST', url: campaignsUrl(), headers: { cookie: creatorCookie }, payload: campaignBody() });
    const { campaignId } = created.json<{ campaignId: string }>();
    const res = await app.inject({
      method: 'POST',
      url: `${campaignsUrl()}/${campaignId}/transitions`,
      headers: { cookie: creatorCookie },
      payload: { expectedVersion: 1, to: 'active' },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ error: { code: 'invalid_request' } });
  });

  it('blocks four-eyes self-approval with 403', async () => {
    const created = await app.inject({ method: 'POST', url: campaignsUrl(), headers: { cookie: creatorCookie }, payload: campaignBody() });
    const { campaignId } = created.json<{ campaignId: string }>();
    await app.inject({
      method: 'POST',
      url: `${campaignsUrl()}/${campaignId}/transitions`,
      headers: { cookie: creatorCookie },
      payload: { expectedVersion: 1, to: 'in_review' },
    });
    const res = await app.inject({
      method: 'POST',
      url: `${campaignsUrl()}/${campaignId}/transitions`,
      headers: { cookie: creatorCookie },
      payload: { expectedVersion: 2, to: 'approved' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('returns 403 when a finance manager tries to create a campaign', async () => {
    const res = await app.inject({ method: 'POST', url: campaignsUrl(), headers: { cookie: financeCookie }, payload: campaignBody() });
    expect(res.statusCode).toBe(403);
  });
});
