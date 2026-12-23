import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryAssetStorage } from '../src/assets/asset-storage.ts';
import { buildServer } from '../src/server.ts';

describe('trial, plan lifecycle, and imports (EP-0316)', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let billingApp: FastifyInstance;
  let orgId: string;
  let accountId: string;
  let ownerRaw: string;
  let adminRaw: string;
  let viewerRaw: string;
  let ownerId: string;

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

  const cookie = (raw: string) => ({ cookie: `episode_session=${raw}` });

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (
      await db.query<{ id: string }>(
        "INSERT INTO organizations (slug, name) VALUES ('agency', 'Agency') RETURNING id"
      )
    ).rows[0]!.id;
    ownerId = await insertUser('owner@example.com');
    const adminId = await insertUser('admin@example.com');
    const viewerId = await insertUser('viewer@example.com');
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [
      orgId,
      ownerId,
    ]);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_admin')", [
      orgId,
      adminId,
    ]);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'client_viewer')", [
      orgId,
      viewerId,
    ]);
    ownerRaw = await sessionFor(ownerId);
    adminRaw = await sessionFor(adminId);
    viewerRaw = await sessionFor(viewerId);
    accountId = (
      await db.query<{ id: string }>(
        "INSERT INTO client_accounts (org_id, name, created_by) VALUES ($1, 'Acme', $2) RETURNING id",
        [orgId, ownerId]
      )
    ).rows[0]!.id;
    const config = loadConfig({ NODE_ENV: 'test' });
    app = buildServer({ config, db, assetStorage: createMemoryAssetStorage() });
    billingApp = buildServer({
      config: loadConfig({ NODE_ENV: 'test', BILLING_ENABLED: 'true' }),
      db,
      assetStorage: createMemoryAssetStorage(),
    });
  });

  afterEach(async () => {
    await app.close();
    await billingApp.close();
    await db.close();
  });

  describe('trial cap', () => {
    it('starts a 14-day trial with the default cap when an organization is created', async () => {
      const { rows } = await db.query<{ plan_key: string; status: string; trial_cap_micros: number }>(
        'SELECT plan_key, status, trial_cap_micros FROM organization_subscriptions WHERE org_id = $1',
        [orgId]
      );
      expect(rows[0]).toMatchObject({ plan_key: 'trial', status: 'trialing', trial_cap_micros: 5000000 });
    });

    it('refuses spend beyond the cap and leaves the used amount unchanged', async () => {
      await db.query('SELECT record_trial_spend($1, 4000000)', [orgId]);
      await expect(db.query('SELECT record_trial_spend($1, 2000000)', [orgId])).rejects.toMatchObject({
        code: '53400',
      });
      const { rows } = await db.query<{ trial_used_micros: string }>(
        'SELECT trial_used_micros FROM organization_subscriptions WHERE org_id = $1',
        [orgId]
      );
      expect(Number(rows[0]!.trial_used_micros)).toBe(4000000);
    });

    it('reports the remaining trial budget through the subscription route', async () => {
      await db.query('SELECT record_trial_spend($1, 1000000)', [orgId]);
      const response = await app.inject({
        method: 'GET',
        url: `/organizations/${orgId}/subscription`,
        headers: cookie(ownerRaw),
      });
      expect(response.statusCode).toBe(200);
      expect(response.json().subscription).toMatchObject({
        planKey: 'trial',
        trialCapMicros: 5000000,
        trialUsedMicros: 1000000,
        trialRemainingMicros: 4000000,
      });
    }, 30_000);
  });

  describe('plan changes', () => {
    it('is disabled while BILLING_ENABLED is false', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/organizations/${orgId}/subscription/plan`,
        headers: cookie(ownerRaw),
        payload: { planKey: 'team' },
      });
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe('billing_disabled');
    });

    it('lets the owner move to a paid plan when billing is enabled', async () => {
      const response = await billingApp.inject({
        method: 'POST',
        url: `/organizations/${orgId}/subscription/plan`,
        headers: cookie(ownerRaw),
        payload: { planKey: 'team' },
      });
      expect(response.statusCode).toBe(204);
      const { rows } = await db.query<{ plan_key: string }>(
        'SELECT plan_key FROM organization_subscriptions WHERE org_id = $1',
        [orgId]
      );
      expect(rows[0]!.plan_key).toBe('team');
    });

    it('refuses a plan change from an admin who is not the owner', async () => {
      const response = await billingApp.inject({
        method: 'POST',
        url: `/organizations/${orgId}/subscription/plan`,
        headers: cookie(adminRaw),
        payload: { planKey: 'team' },
      });
      expect(response.statusCode).toBe(403);
    });
  });

  describe('imports', () => {
    const importPayload = {
      sourceKind: 'asset_archive',
      sourceLabel: 'Q3 shoot archive',
      ownershipBasis: 'licensed',
      rightsHolder: 'Acme Studios',
      rightsExpiresOn: '2030-01-01',
      provenance: { received: 'dropbox', batch: 3 },
    };

    it('records an import with provenance and ownership for an agency member', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/organizations/${orgId}/imports`,
        headers: cookie(adminRaw),
        payload: { ...importPayload, accountId },
      });
      expect(response.statusCode).toBe(201);
      const list = await app.inject({
        method: 'GET',
        url: `/organizations/${orgId}/imports`,
        headers: cookie(adminRaw),
      });
      expect(list.json().imports[0]).toMatchObject({
        ownershipBasis: 'licensed',
        rightsHolder: 'Acme Studios',
        rightsExpiresOn: '2030-01-01',
      });
    });

    it('rejects an unknown ownership basis', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/organizations/${orgId}/imports`,
        headers: cookie(adminRaw),
        payload: { ...importPayload, accountId, ownershipBasis: 'unknown' },
      });
      expect(response.statusCode).toBe(422);
    });

    it('rejects rights that have already expired', async () => {
      const response = await app.inject({
        method: 'POST',
        url: `/organizations/${orgId}/imports`,
        headers: cookie(adminRaw),
        payload: { ...importPayload, accountId, rightsExpiresOn: '2000-01-01' },
      });
      expect(response.statusCode).toBe(422);
    });

    it('does not let a client viewer record or read imports', async () => {
      const post = await app.inject({
        method: 'POST',
        url: `/organizations/${orgId}/imports`,
        headers: cookie(viewerRaw),
        payload: { ...importPayload, accountId },
      });
      expect(post.statusCode).toBe(403);
      const get = await app.inject({
        method: 'GET',
        url: `/organizations/${orgId}/imports`,
        headers: cookie(viewerRaw),
      });
      expect(get.statusCode).toBe(404);
    });
  });
});
