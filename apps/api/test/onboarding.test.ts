import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryAssetStorage } from '../src/assets/asset-storage.ts';
import { buildServer } from '../src/server.ts';

describe('onboarding checklist (EP-0315)', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let agencyId: string;
  let brandId: string;
  let accountId: string;
  let adminRaw: string;
  let viewerRaw: string;
  let outsiderRaw: string;
  let adminId: string;

  const insertUser = async (email: string): Promise<string> =>
    (
      await db.query<{ id: string }>(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
        [email, 'x']
      )
    ).rows[0]!.id;

  const sessionFor = async (userId: string): Promise<string> => {
    const raw = randomBytes(32).toString('hex');
    await db.query(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [hashToken(raw), userId]
    );
    return raw;
  };

  const get = (raw: string, url: string) =>
    app.inject({
      method: 'GET',
      url,
      headers: { cookie: `episode_session=${raw}` },
    });

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    agencyId = (
      await db.query<{ id: string }>(
        "INSERT INTO organizations (slug, name) VALUES ('agency', 'Agency') RETURNING id"
      )
    ).rows[0]!.id;
    brandId = (
      await db.query<{ id: string }>(
        "INSERT INTO organizations (slug, name, workspace_kind, self_approval_allowed) VALUES ('brand', 'Brand', 'direct_brand', true) RETURNING id"
      )
    ).rows[0]!.id;
    adminId = await insertUser('admin@example.com');
    const viewerId = await insertUser('viewer@example.com');
    const outsiderId = await insertUser('outsider@example.com');
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($3, $2, 'organization_owner')",
      [agencyId, adminId, brandId]
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'client_viewer')", [
      agencyId,
      viewerId,
    ]);
    adminRaw = await sessionFor(adminId);
    viewerRaw = await sessionFor(viewerId);
    outsiderRaw = await sessionFor(outsiderId);
    accountId = (
      await db.query<{ id: string }>(
        "INSERT INTO client_accounts (org_id, name, created_by) VALUES ($1, 'Acme', $2) RETURNING id",
        [agencyId, adminId]
      )
    ).rows[0]!.id;
    app = buildServer({
      config: loadConfig({ NODE_ENV: 'test' }),
      db,
      assetStorage: createMemoryAssetStorage(),
    });
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('answers 404 to non-members, client viewers, and direct-brand account scope', async () => {
    expect((await get(outsiderRaw, `/organizations/${agencyId}/onboarding`)).statusCode).toBe(404);
    expect((await get(viewerRaw, `/organizations/${agencyId}/onboarding`)).statusCode).toBe(404);
    expect(
      (await get(adminRaw, `/organizations/${brandId}/onboarding?accountId=${accountId}`)).statusCode
    ).toBe(404);
    expect(
      (await get(adminRaw, `/organizations/${agencyId}/onboarding?accountId=not-a-uuid`)).statusCode
    ).toBe(404);
  });

  it('gives a solo direct brand the B1 checklist with no agency concepts', async () => {
    const res = await get(adminRaw, `/organizations/${brandId}/onboarding`);
    expect(res.statusCode).toBe(200);
    const { onboarding } = res.json();
    expect(onboarding.scenario).toBe('B1');
    expect(onboarding.steps.map((s: { id: string }) => s.id)).toEqual([
      'brand_profile',
      'first_campaign',
      'first_approval',
    ]);
    expect(onboarding.nextStepId).toBe('brand_profile');
    expect(onboarding.stalled).toBe(false);
  });

  it('marks steps complete from real records and moves next to the first open step', async () => {
    await db.query(
      "INSERT INTO brand_profile_versions (org_id, version, body, edited_by, edited_at) VALUES ($1, 1, '{}', $2, now())",
      [brandId, adminId]
    );
    const { onboarding } = (await get(adminRaw, `/organizations/${brandId}/onboarding`)).json();
    expect(onboarding.completed).toBe(1);
    expect(onboarding.steps[0]).toMatchObject({
      id: 'brand_profile',
      complete: true,
    });
    expect(onboarding.nextStepId).toBe('first_campaign');
  });

  it('gives an agency with no account the C1 checklist that starts with the first account', async () => {
    const { onboarding } = (await get(adminRaw, `/organizations/${agencyId}/onboarding`)).json();
    expect(onboarding.scenario).toBe('C1');
    expect(onboarding.steps[0]).toMatchObject({ id: 'first_account' });
    expect(onboarding.steps.map((s: { id: string }) => s.id)).not.toContain('team_member');
  });

  it('gives an account-scoped agency view the C5a checklist for that account only', async () => {
    const { onboarding } = (
      await get(adminRaw, `/organizations/${agencyId}/onboarding?accountId=${accountId}`)
    ).json();
    expect(onboarding.scenario).toBe('C5a');
    expect(onboarding.scope).toBe('account');
    expect(onboarding.steps.map((s: { id: string }) => s.id)).toEqual(['first_brief', 'first_campaign']);
  });
});
