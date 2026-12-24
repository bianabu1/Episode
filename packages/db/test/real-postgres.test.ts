import { createServer } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import EmbeddedPostgres from 'embedded-postgres';
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertLeastPrivilegeConnection, migrate, MIGRATIONS_DIR } from '../src/index.ts';

// EP-0204: runs the migrations and the tenant-isolation check against a real PostgreSQL 16 server.
// The server is a throwaway local instance started by this test, with a password that exists only
// in this file for the lifetime of the run. It is not the owner's database.

const SUPERUSER = 'ep_test';
const SUPERUSER_PASSWORD = 'ep-test-local-only';

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

// migrate() is written against the PGlite surface (exec, query, transaction). This adapter gives a
// pg client the same surface so the production migration runner is exercised unchanged.
interface PgAdapter {
  exec(sql: string): Promise<unknown>;
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
  transaction<T>(fn: (tx: PgAdapter) => Promise<T>): Promise<T>;
}

function pgAdapter(client: pg.Client): PgAdapter {
  const adapter: PgAdapter = {
    exec: (sql) => client.query(sql),
    query: (sql, params) => client.query(sql, params),
    transaction: async (fn) => {
      await client.query('BEGIN');
      try {
        const result = await fn(adapter);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    },
  };
  return adapter;
}

describe('tenant isolation on a real PostgreSQL server (EP-0204)', () => {
  let server: EmbeddedPostgres;
  let client: pg.Client;
  let port: number;

  beforeAll(async () => {
    // A port can be taken between being picked and being bound, and startup can be slow under load.
    // Each attempt uses a new port and data directory; a failed attempt is stopped before the next.
    let lastError: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
      port = await freePort();
      server = new EmbeddedPostgres({
        databaseDir: mkdtempSync(join(tmpdir(), 'ep-pg-')),
        user: SUPERUSER,
        password: SUPERUSER_PASSWORD,
        port,
        persistent: false,
        onLog: () => {},
        onError: () => {},
      });
      try {
        await server.initialise();
        await server.start();
        lastError = undefined;
        break;
      } catch (error) {
        lastError = error;
        await server.stop().catch(() => undefined);
      }
    }
    if (lastError !== undefined) throw lastError;
    client = new pg.Client({ host: '127.0.0.1', port, user: SUPERUSER, password: SUPERUSER_PASSWORD, database: 'postgres' });
    await client.connect();
    await client.query('CREATE DATABASE episode_test');
    await client.end();
    client = new pg.Client({ host: '127.0.0.1', port, user: SUPERUSER, password: SUPERUSER_PASSWORD, database: 'episode_test' });
    await client.connect();
  }, 300_000);

  afterAll(async () => {
    await client?.end().catch(() => undefined);
    await server?.stop().catch(() => undefined);
  });

  it('applies every migration on a real PostgreSQL server', async () => {
    const applied = await migrate(pgAdapter(client) as unknown as PGlite, MIGRATIONS_DIR);
    const { rows } = await client.query<{ count: string }>('SELECT count(*) FROM schema_migrations');
    expect(applied.length).toBeGreaterThan(0);
    expect(Number(rows[0]!.count)).toBe(applied.length);
  });

  it('denies the application role any direct table access, so tenant data is reachable only through functions', async () => {
    await expect(client.query('SET ROLE episode_app; SELECT count(*) FROM scenes; RESET ROLE')).rejects.toMatchObject({
      code: '42501',
    });
    await client.query('RESET ROLE');
  });

  it('returns no tenant rows without a tenant context, and only the caller\'s rows with one', async () => {
    const orgA = (await client.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('rls-a', 'A') RETURNING id")).rows[0]!.id;
    const orgB = (await client.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('rls-b', 'B') RETURNING id")).rows[0]!.id;
    const user = (await client.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('rls@example.com', 'x') RETURNING id")).rows[0]!.id;
    await client.query("INSERT INTO scenes (org_id, title, created_by) VALUES ($1, 'Scene A', $2)", [orgA, user]);

    // Grant SELECT to the application role for this test only, so the policy itself is exercised.
    await client.query('GRANT SELECT ON scenes TO episode_app');
    const countAs = async (orgSetting: string) => {
      await client.query('BEGIN');
      try {
        await client.query('SET LOCAL ROLE episode_app');
        await client.query("SELECT set_config('app.org_id', $1, true)", [orgSetting]);
        const { rows } = await client.query<{ count: string }>('SELECT count(*) FROM scenes');
        return Number(rows[0]!.count);
      } finally {
        await client.query('ROLLBACK');
      }
    };

    expect(await countAs('')).toBe(0);
    expect(await countAs(orgB)).toBe(0);
    expect(await countAs(orgA)).toBe(1);
    await client.query('REVOKE SELECT ON scenes FROM episode_app');
  });

  it('refuses a tenant call that names another organization, through the authorization functions', async () => {
    const orgX = (await client.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('authz-x', 'X') RETURNING id")).rows[0]!.id;
    const orgY = (await client.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('authz-y', 'Y') RETURNING id")).rows[0]!.id;
    const ownerX = (await client.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('owner-x@example.com', 'x') RETURNING id")).rows[0]!.id;
    const ownerY = (await client.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('owner-y@example.com', 'x') RETURNING id")).rows[0]!.id;
    await client.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($3, $4, 'organization_owner')",
      [orgX, ownerX, orgY, ownerY],
    );
    const tokenFor = async (userId: string) => {
      const hash = randomBytes(32).toString('hex');
      await client.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
      return hash;
    };
    const tokenX = await tokenFor(ownerX);
    const tokenY = await tokenFor(ownerY);

    const scene = (await client.query<{ id: string }>('SELECT create_scene($1, $2, $3) AS id', [tokenX, orgX, 'Authz scene'])).rows[0]!.id;

    // Owner of Y reads X's scene by naming Y: the scene is not in Y.
    await expect(client.query('SELECT * FROM list_scene_references($1, $2, $3)', [tokenY, orgY, scene])).rejects.toMatchObject({
      code: 'P0002',
    });
    // Owner of Y names X's organization: no membership in X, so the actor check refuses.
    await expect(client.query('SELECT * FROM list_scene_references($1, $2, $3)', [tokenY, orgX, scene])).rejects.toMatchObject({
      code: '42501',
    });
    // Owner of Y cannot create a scene in X.
    await expect(client.query('SELECT create_scene($1, $2, $3)', [tokenY, orgX, 'Intrusion'])).rejects.toMatchObject({
      code: '42501',
    });
  });

  it('lets exactly one of two concurrent deliveries claim a provider event (G1)', async () => {
    const claimOnNewConnection = async () => {
      const other = new pg.Client({ host: '127.0.0.1', port, user: SUPERUSER, password: SUPERUSER_PASSWORD, database: 'episode_test' });
      await other.connect();
      try {
        const { rows } = await other.query<{ claimed: boolean }>('SELECT claim_webhook_event($1, $2) AS claimed', ['evt-race-1', 'job-race']);
        return rows[0]!.claimed === true;
      } finally {
        await other.end();
      }
    };
    const results = await Promise.all([claimOnNewConnection(), claimOnNewConnection(), claimOnNewConnection()]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('serves an asset download only to its own organization (storage path)', async () => {
    const orgP = (await client.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('asset-p', 'P') RETURNING id")).rows[0]!.id;
    const orgQ = (await client.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('asset-q', 'Q') RETURNING id")).rows[0]!.id;
    const ownerP = (await client.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('owner-p@example.com', 'x') RETURNING id")).rows[0]!.id;
    const ownerQ = (await client.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('owner-q@example.com', 'x') RETURNING id")).rows[0]!.id;
    await client.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($3, $4, 'organization_owner')",
      [orgP, ownerP, orgQ, ownerQ],
    );
    const tokenP = randomBytes(32).toString('hex');
    const tokenQ = randomBytes(32).toString('hex');
    await client.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour'), ($3, $4, now() + interval '1 hour')", [
      tokenP,
      ownerP,
      tokenQ,
      ownerQ,
    ]);

    const asset = randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    const version = randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    await client.query(
      "SELECT create_asset($1, $2, $3, $4, '', 'Logo', 'image', $5::text[], 'owned', 'org-p/logo.png', 'image/png', 10, $6, 'clean', 'object', '{}'::jsonb)",
      [tokenP, orgP, asset, version, [], 'a'.repeat(64)],
    );

    const served = await client.query<{ storage_key: string }>('SELECT storage_key FROM get_asset_version_for_download($1, $2, $3, $4)', [
      tokenP,
      orgP,
      asset,
      version,
    ]);
    expect(served.rows).toEqual([expect.objectContaining({ storage_key: 'org-p/logo.png' })]);

    // The other tenant's owner, naming its own organization, does not have this asset.
    await expect(client.query('SELECT * FROM get_asset_version_for_download($1, $2, $3, $4)', [tokenQ, orgQ, asset, version])).rejects.toMatchObject({
      code: expect.stringMatching(/^(42501|P0002)$/),
    });
    // The owner of P naming Q's organization is refused by the actor check.
    await expect(client.query('SELECT * FROM get_asset_version_for_download($1, $2, $3, $4)', [tokenP, orgQ, asset, version])).rejects.toMatchObject({
      code: expect.stringMatching(/^(42501|P0002)$/),
    });
  });

  it('refuses a cross-tenant brand profile read and hides routing decisions from other tenants (EP-0204)', async () => {
    const orgM = (await client.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('iso-m', 'M') RETURNING id")).rows[0]!.id;
    const orgN = (await client.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('iso-n', 'N') RETURNING id")).rows[0]!.id;
    const ownerM = (await client.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('iso-owner-m@example.com', 'x') RETURNING id")).rows[0]!.id;
    const ownerN = (await client.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('iso-owner-n@example.com', 'x') RETURNING id")).rows[0]!.id;
    await client.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($3, $4, 'organization_owner')",
      [orgM, ownerM, orgN, ownerN],
    );
    const tokenM = randomBytes(32).toString('hex');
    const tokenN = randomBytes(32).toString('hex');
    await client.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour'), ($3, $4, now() + interval '1 hour')", [
      tokenM,
      ownerM,
      tokenN,
      ownerN,
    ]);

    await client.query(
      "SELECT record_routing_decision($1, $2, 'iso-job', 'video', 'routing-v1', 'selected', 'a/m', 'a/m', 0, NULL, '{}'::jsonb)",
      [tokenM, orgM],
    );

    await client.query('GRANT SELECT ON provider_routing_decisions TO episode_app');
    const countAs = async (orgSetting: string) => {
      await client.query('BEGIN');
      try {
        await client.query('SET LOCAL ROLE episode_app');
        await client.query("SELECT set_config('app.org_id', $1, true)", [orgSetting]);
        const { rows } = await client.query<{ count: string }>('SELECT count(*) FROM provider_routing_decisions');
        return Number(rows[0]!.count);
      } finally {
        await client.query('ROLLBACK');
      }
    };
    expect(await countAs(orgN)).toBe(0);
    expect(await countAs(orgM)).toBe(1);
    await client.query('REVOKE SELECT ON provider_routing_decisions FROM episode_app');

    await expect(client.query('SELECT * FROM brand_profile_latest($1, $2)', [tokenN, orgM])).rejects.toMatchObject({
      code: expect.stringMatching(/^(42501|P0002)$/),
    });
  });

  it('lets only the application role execute the webhook claim functions (RT-0020)', async () => {
    const { rows } = await client.query<{ fn: string; auth: boolean; app: boolean }>(
      `SELECT fn,
              has_function_privilege('episode_auth', fn, 'EXECUTE') AS auth,
              has_function_privilege('episode_app', fn, 'EXECUTE') AS app
       FROM (VALUES ('claim_webhook_event(text,text)'), ('release_webhook_event(text,text)')) AS f(fn)`,
    );
    expect(rows).toEqual([
      { fn: 'claim_webhook_event(text,text)', auth: false, app: true },
      { fn: 'release_webhook_event(text,text)', auth: false, app: true },
    ]);
  });

  it('lets only the application role execute the identity lifecycle functions (EP-0209, EP-0210)', async () => {
    const fns = ['transfer_ownership(text,uuid,uuid)', 'accept_terms(text,text)', 'terms_accepted(text,text)', 'set_active_organization(text,uuid)', 'active_organization(text)', 'leave_organization(text,uuid)', 'publish_agent_version(text,text,int)', 'request_agent_approval(text,uuid,text,text,int,text,text,timestamptz)', 'decide_agent_approval(text,uuid,uuid,text,text)', 'agent_may_resume(text,uuid,uuid,int,text)', 'add_context_item(text,uuid,text,text,text,text,text,text)', 'retrieve_context(text,uuid,text,text)', 'start_agent_run(text,uuid,text,text,int)', 'record_agent_event(text,uuid,uuid,text,jsonb,bigint)', 'finish_agent_run(text,uuid,uuid,text)', 'replay_agent_run(text,uuid,uuid)', 'agent_cost_summary(text,uuid)', 'sweep_timed_out_runs(text)', 'register_agent_tool(text,text,text,text,text[],text)', 'wait_for_approval(text,uuid,uuid,uuid)', 'resume_run(text,uuid,uuid,int,text)', 'record_eval_score(text,text,int,text,int,int)', 'record_credit_entry(text,uuid,text,text,bigint,uuid,text,text)', 'credit_available(text,uuid,text)', 'record_provenance(text,uuid,text,text,text,text,text,text,jsonb,bigint,text,date,text[])', 'trace_asset(text,uuid,text)', 'grant_consent(text,uuid,text,text,text,timestamptz)', 'revoke_consent(text,uuid,uuid)', 'consent_active(text,uuid,text,text,text)', 'publish_workflow_version(text,uuid,text,jsonb)', 'start_workflow_run(text,uuid,text,int)', 'run_definition(text,uuid,uuid)', 'schedule_calendar_item(text,uuid,text,text,timestamptz)', 'reschedule_calendar_item(text,uuid,uuid,timestamptz,boolean)', 'mark_calendar_item_published(text,uuid,uuid)', 'calendar_for_channel(text,uuid,text)', 'platform_transition_tenant(text,uuid,text,text,uuid,uuid)', 'record_router_change(text,text,text,jsonb,jsonb)', 'promote_artifact(text,text,text)', 'open_incident(text,boolean)', 'advance_incident(text,uuid,text,text)', 'record_incident_review(text,uuid,text)', 'record_subscription_event(text,uuid,text,text,text,text,timestamptz)', 'set_budget_guard(text,uuid,text,text,bigint,text)', 'budget_verdict(text,uuid,text,text,bigint)', 'record_failure_settlement(text,uuid,text,text,text,text,text,bigint,bigint)', 'reconcile_period(text,uuid,text)', 'publish_queue_add(text,uuid,text,text,uuid)', 'publish_queue_move(text,uuid,uuid,text,text,text)', 'record_change_request(text,uuid,uuid,int,text[],text)', 'change_request_history(text,uuid,uuid)', 'platform_finance_totals(text,text)', 'platform_failure_costs(text,text)'];
    const { rows } = await client.query<{ fn: string; auth: boolean; app: boolean }>(
      `SELECT fn,
              has_function_privilege('episode_auth', fn, 'EXECUTE') AS auth,
              has_function_privilege('episode_app', fn, 'EXECUTE') AS app
       FROM unnest($1::text[]) AS f(fn)`,
      [fns],
    );
    expect(rows).toEqual(fns.map((fn) => ({ fn, auth: false, app: true })));
  });

  it('gives platform agents their own role: registry read only, no tenant tables, no customer functions (EP-0510)', async () => {
    // Each check runs in its own transaction, because a denied statement aborts the transaction it is in.
    const asPlatformRole = async (sql: string) => {
      await client.query('BEGIN');
      try {
        await client.query('SET LOCAL ROLE episode_platform');
        return await client.query<{ count: string }>(sql);
      } finally {
        await client.query('ROLLBACK');
      }
    };
    const registry = await asPlatformRole('SELECT count(*) FROM agent_versions');
    expect(Number(registry.rows[0]!.count)).toBeGreaterThanOrEqual(0);
    await expect(asPlatformRole('SELECT count(*) FROM context_items')).rejects.toMatchObject({ code: '42501' });
    await expect(asPlatformRole('SELECT count(*) FROM agent_task_runs')).rejects.toMatchObject({ code: '42501' });

    const privileges = await client.query<{ fn: string; allowed: boolean }>(
      `SELECT fn, has_function_privilege('episode_platform', fn, 'EXECUTE') AS allowed
       FROM unnest(ARRAY['start_agent_run(text,uuid,text,text,int)', 'retrieve_context(text,uuid,text,text)']) AS f(fn)`,
    );
    expect(privileges.rows.every((r) => r.allowed === false)).toBe(true);
  });

  it('refuses a superuser connection and accepts a least-privilege login role (RT-0007 guard)', async () => {
    await expect(assertLeastPrivilegeConnection(client)).rejects.toThrow(/superuser or bypasses RLS/);

    const login = 'ep_login_least';
    await client.query(`CREATE ROLE ${login} LOGIN PASSWORD 'ep-least-local-only' NOSUPERUSER NOBYPASSRLS`);
    const limited = new pg.Client({ host: '127.0.0.1', port, user: login, password: 'ep-least-local-only', database: 'episode_test' });
    await limited.connect();
    try {
      await expect(assertLeastPrivilegeConnection(limited)).resolves.toBeUndefined();
    } finally {
      await limited.end();
      await client.query(`DROP ROLE IF EXISTS ${login}`);
    }
  });
});
