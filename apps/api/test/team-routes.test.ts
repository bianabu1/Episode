import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClientAccount } from '../src/briefs/briefs-store.ts';
import { buildServer } from '../src/server.ts';

type TeamView = {
  studios: Array<{
    studioId: string;
    name: string;
    members: Array<{ userId: string; email: string; role: string }>;
    workload: { draft: number; inReview: number; approved: number; active: number; paused: number };
  }>;
  unassignedOpenCampaigns: number;
};

describe('team and studio routes', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let orgId: string;
  let otherOrgId: string;
  let accountId: string;
  let ownerCookie: string;
  let creatorCookie: string;
  let memberCookie: string;
  let viewerCookie: string;
  let creatorId: string;
  let memberId: string;
  let viewerId: string;
  let outsiderOrgUserId: string;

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

  const campaignsUrl = () => `/organizations/${orgId}/campaigns`;
  const teamUrl = () => `/organizations/${orgId}/team`;
  const studiosUrl = () => `/organizations/${orgId}/studios`;

  const createCampaign = async (title: string): Promise<{ campaignId: string }> => {
    const res = await app.inject({
      method: 'POST',
      url: campaignsUrl(),
      headers: { cookie: creatorCookie },
      payload: {
        accountId,
        title,
        objective: 'Grow sign-ups',
        strategy: 'Lead with short-form video',
        platforms: ['instagram'],
        budgetCents: 500000,
        budgetCurrency: 'USD',
        startsOn: '2030-03-01',
        endsOn: '2030-03-31',
        contentLanguage: 'en-US',
      },
    });
    expect(res.statusCode).toBe(201);
    return res.json<{ campaignId: string }>();
  };

  const createStudio = async (name: string, cookie = ownerCookie) =>
    app.inject({ method: 'POST', url: studiosUrl(), headers: { cookie }, payload: { name } });

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id")).rows[0]!.id;
    otherOrgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-b', 'B') RETURNING id")).rows[0]!.id;
    const ownerId = await insertUser('owner@example.com');
    creatorId = await insertUser('creative@example.com');
    memberId = await insertUser('member@example.com');
    viewerId = await insertUser('viewer@example.com');
    const outsider = await insertUser('outsider@example.com');
    outsiderOrgUserId = await insertUser('other-org@example.com');
    await db.query(
      `INSERT INTO memberships (org_id, user_id, role) VALUES
         ($1, $2, 'organization_owner'), ($1, $3, 'creative_manager'),
         ($1, $4, 'team_member'), ($1, $5, 'client_viewer')`,
      [orgId, ownerId, creatorId, memberId, viewerId],
    );
    await db.query(
      `INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'team_member')`,
      [otherOrgId, outsider, outsiderOrgUserId],
    );
    ownerCookie = await cookieFor(ownerId);
    creatorCookie = await cookieFor(creatorId);
    memberCookie = await cookieFor(memberId);
    viewerCookie = await cookieFor(viewerId);
    accountId = await createClientAccount(db, { tokenHash: hashToken(ownerCookie.split('=')[1]!), orgId, name: 'Acme Retail' });
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }), db });
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('lets agency roles create a studio and add an agency member to it', async () => {
    const created = await createStudio('Motion studio');
    expect(created.statusCode).toBe(201);
    const { studioId } = created.json<{ studioId: string }>();

    const added = await app.inject({
      method: 'POST',
      url: `${studiosUrl()}/${studioId}/members`,
      headers: { cookie: ownerCookie },
      payload: { userId: memberId },
    });
    expect(added.statusCode).toBe(201);

    const team = await app.inject({ method: 'GET', url: teamUrl(), headers: { cookie: ownerCookie } });
    expect(team.statusCode).toBe(200);
    const view = team.json<TeamView>();
    expect(view.studios).toEqual([
      expect.objectContaining({
        studioId,
        name: 'Motion studio',
        members: [expect.objectContaining({ userId: memberId, role: 'team_member' })],
      }),
    ]);
  });

  it('reports studio-level workload counts and never per-person activity', async () => {
    const { studioId } = (await createStudio('Social studio')).json<{ studioId: string }>();
    const { campaignId } = await createCampaign('Assigned launch');
    await createCampaign('Unassigned launch');
    await app.inject({
      method: 'POST',
      url: `${campaignsUrl()}/${campaignId}/studio`,
      headers: { cookie: ownerCookie },
      payload: { studioId, expectedVersion: 1 },
    });

    const view = (await app.inject({ method: 'GET', url: teamUrl(), headers: { cookie: ownerCookie } })).json<TeamView>();
    expect(view.studios[0]!.workload).toEqual({ draft: 1, inReview: 0, approved: 0, active: 0, paused: 0 });
    expect(view.unassignedOpenCampaigns).toBe(1);
  });

  it('returns 404 for a client viewer on the team read', async () => {
    const res = await app.inject({ method: 'GET', url: teamUrl(), headers: { cookie: viewerCookie } });
    expect(res.statusCode).toBe(404);
  });

  it('returns 403 when a team member tries to create a studio', async () => {
    const res = await createStudio('Blocked studio', memberCookie);
    expect(res.statusCode).toBe(403);
  });

  it('rejects adding a non-agency user to a studio with 422', async () => {
    const { studioId } = (await createStudio('Gated studio')).json<{ studioId: string }>();
    const res = await app.inject({
      method: 'POST',
      url: `${studiosUrl()}/${studioId}/members`,
      headers: { cookie: ownerCookie },
      payload: { userId: viewerId },
    });
    expect(res.statusCode).toBe(422);
  });

  it('returns 404 when the user belongs to another organization', async () => {
    const { studioId } = (await createStudio('Tenant studio')).json<{ studioId: string }>();
    const res = await app.inject({
      method: 'POST',
      url: `${studiosUrl()}/${studioId}/members`,
      headers: { cookie: ownerCookie },
      payload: { userId: outsiderOrgUserId },
    });
    expect(res.statusCode).toBe(404);
  });

  it('hides a member who was demoted to client viewer from the team view', async () => {
    const { studioId } = (await createStudio('Demotion studio')).json<{ studioId: string }>();
    await app.inject({
      method: 'POST',
      url: `${studiosUrl()}/${studioId}/members`,
      headers: { cookie: ownerCookie },
      payload: { userId: creatorId },
    });
    await db.query("UPDATE memberships SET role = 'client_viewer' WHERE org_id = $1 AND user_id = $2", [orgId, creatorId]);

    const view = (await app.inject({ method: 'GET', url: teamUrl(), headers: { cookie: ownerCookie } })).json<TeamView>();
    expect(view.studios[0]!.members).toEqual([]);
  });

  it('removes a studio member and returns 404 for a second removal', async () => {
    const { studioId } = (await createStudio('Removal studio')).json<{ studioId: string }>();
    await app.inject({
      method: 'POST',
      url: `${studiosUrl()}/${studioId}/members`,
      headers: { cookie: ownerCookie },
      payload: { userId: memberId },
    });
    const url = `${studiosUrl()}/${studioId}/members/${memberId}`;
    expect((await app.inject({ method: 'DELETE', url, headers: { cookie: ownerCookie } })).statusCode).toBe(204);
    expect((await app.inject({ method: 'DELETE', url, headers: { cookie: ownerCookie } })).statusCode).toBe(404);
  });

  it('returns 409 when assigning a completed campaign to a studio', async () => {
    const { studioId } = (await createStudio('Late studio')).json<{ studioId: string }>();
    const { campaignId } = await createCampaign('Finished launch');
    await db.query("UPDATE campaigns SET status = 'completed' WHERE id = $1", [campaignId]);
    const res = await app.inject({
      method: 'POST',
      url: `${campaignsUrl()}/${campaignId}/studio`,
      headers: { cookie: ownerCookie },
      payload: { studioId, expectedVersion: 1 },
    });
    expect(res.statusCode).toBe(409);
  });

  it('returns 409 when the expected campaign version is stale', async () => {
    const { studioId } = (await createStudio('Stale studio')).json<{ studioId: string }>();
    const { campaignId } = await createCampaign('Stale launch');
    const res = await app.inject({
      method: 'POST',
      url: `${campaignsUrl()}/${campaignId}/studio`,
      headers: { cookie: ownerCookie },
      payload: { studioId, expectedVersion: 7 },
    });
    expect(res.statusCode).toBe(409);
  });

  it('rejects an expected version outside the integer range before it reaches SQL', async () => {
    const { studioId } = (await createStudio('Range studio')).json<{ studioId: string }>();
    const { campaignId } = await createCampaign('Range launch');
    const res = await app.inject({
      method: 'POST',
      url: `${campaignsUrl()}/${campaignId}/studio`,
      headers: { cookie: ownerCookie },
      payload: { studioId, expectedVersion: 2147483648 },
    });
    expect(res.statusCode).toBe(400);
  });
});
