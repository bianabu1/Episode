import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-1102 and EP-1118 on the database: tenant transitions follow the rules and deletion needs two approvers; router changes are
// recorded with a reason and a benchmark, and the history cannot be edited.

describe('platform tenant lifecycle and router changes (EP-1102, EP-1118)', () => {
  let db: PGlite;
  let org: string;
  let owner: string;
  let ownerToken: string;
  let supportToken: string;
  let approverB: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('life-a', 'A') RETURNING id")).rows[0]!.id;
    owner = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('life-owner@episode.test', 'platform_owner') RETURNING id")).rows[0]!.id;
    approverB = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('life-admin@episode.test', 'platform_administrator') RETURNING id")).rows[0]!.id;
    const support = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('life-support@episode.test', 'platform_support') RETURNING id")).rows[0]!.id;
    ownerToken = randomBytes(32).toString('hex');
    supportToken = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [ownerToken, owner]);
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [supportToken, support]);
  });

  const transition = (to: string, reason = 'owner request', a: string | null = null, b: string | null = null) =>
    db.query('SELECT platform_transition_tenant($1, $2, $3, $4, $5, $6)', [ownerToken, org, to, reason, a, b]);

  it('suspends a tenant, reactivates it, and records each transition', async () => {
    await transition('suspended', 'unpaid invoice');
    await transition('active', 'paid');
    const history = await db.query<{ from_state: string; to_state: string }>('SELECT from_state, to_state FROM tenant_lifecycle_history ORDER BY id');
    expect(history.rows).toEqual([
      { from_state: 'active', to_state: 'suspended' },
      { from_state: 'suspended', to_state: 'active' },
    ]);
  });

  it('refuses a transition the lifecycle does not allow, such as deleting an active tenant', async () => {
    await expect(transition('deleted', 'request', owner, approverB)).rejects.toMatchObject({ code: '55000' });
  });

  it('deletes a closing tenant only with two different approvers', async () => {
    await transition('suspended');
    await transition('closing');
    await expect(transition('deleted', 'request', owner, owner)).rejects.toMatchObject({ code: '42501' });
    await transition('deleted', 'request', owner, approverB);
    const state = await db.query<{ state: string }>('SELECT state FROM tenant_lifecycle WHERE org_id = $1', [org]);
    expect(state.rows[0]!.state).toBe('deleted');
  });

  it('refuses a support session to change tenant lifecycle or routing', async () => {
    await expect(db.query('SELECT platform_transition_tenant($1, $2, $3, $4, $5, $6)', [supportToken, org, 'suspended', 'x', null, null])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT record_router_change($1, $2, $3, $4::jsonb, $5::jsonb)', [supportToken, 'tune', 'bench', '{}', '{}'])).rejects.toMatchObject({ code: '42501' });
  });

  it('records a router change with its reason and benchmark, and never edits it', async () => {
    await db.query('SELECT record_router_change($1, $2, $3, $4::jsonb, $5::jsonb)', [ownerToken, 'latency lead', 'docs/adr/0070-benchmark.md', '{"a":70}', '{"a":40}']);
    await expect(db.query('SELECT record_router_change($1, $2, $3, $4::jsonb, $5::jsonb)', [ownerToken, 'tune', '   ', '{}', '{}'])).rejects.toThrow();
    const rows = await db.query<{ config_version: number; benchmark_ref: string }>('SELECT config_version, benchmark_ref FROM router_changes');
    expect(rows.rows).toEqual([{ config_version: 1, benchmark_ref: 'docs/adr/0070-benchmark.md' }]);
    await expect(db.query("UPDATE router_changes SET reason = 'edited'")).rejects.toMatchObject({ code: '42501' });
  });
});
