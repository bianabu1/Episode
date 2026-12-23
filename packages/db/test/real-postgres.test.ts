import { createServer } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import EmbeddedPostgres from 'embedded-postgres';
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate, MIGRATIONS_DIR } from '../src/index.ts';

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
    await server.initialise();
    await server.start();
    client = new pg.Client({ host: '127.0.0.1', port, user: SUPERUSER, password: SUPERUSER_PASSWORD, database: 'postgres' });
    await client.connect();
    await client.query('CREATE DATABASE episode_test');
    await client.end();
    client = new pg.Client({ host: '127.0.0.1', port, user: SUPERUSER, password: SUPERUSER_PASSWORD, database: 'episode_test' });
    await client.connect();
  }, 120_000);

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
});
