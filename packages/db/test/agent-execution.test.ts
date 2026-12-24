import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0509: runs start only from published versions, events are redacted and replayable, and a run
// that exceeds its cost limit stops and escalates.

const contract = {
  agent_id: 'brief_writer',
  version: 1,
  display_name: 'Brief Writer',
  agent_role: 'writer',
  department: 'creative',
  agent_group: 'customer',
  department_color_role: 'creative',
  identity_glyph_ref: 'glyph/brief-writer',
  allowed_tools: ['read_brief'],
  permission_scope: 'brief:read',
  input_schema_version: 'in.v1',
  output_schema_version: 'out.v1',
  timeout_seconds: 120,
  retry_max: 2,
  cost_limit_micros: 1000,
  escalation_rule: 'escalate to the team leader after one failed attempt',
};

describe('agent execution records, replay and cost limits (EP-0509)', () => {
  let db: PGlite;
  let org: string;
  let otherOrg: string;
  let writer: string;
  let viewer: string;
  let outsider: string;
  let writerToken: string;
  let viewerToken: string;
  let outsiderToken: string;
  let platformOwnerToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };
  const userNamed = async (email: string) => (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('run-a', 'A') RETURNING id")).rows[0]!.id;
    otherOrg = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('run-b', 'B') RETURNING id")).rows[0]!.id;
    writer = await userNamed('run-writer@example.com');
    viewer = await userNamed('run-viewer@example.com');
    outsider = await userNamed('run-outsider@example.com');
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'client_viewer')", [org, writer, viewer]);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [otherOrg, outsider]);
    writerToken = await tokenFor(writer);
    viewerToken = await tokenFor(viewer);
    outsiderToken = await tokenFor(outsider);

    // A platform owner publishes the contract, so the run uses an owner-approved version.
    const identity = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('run-owner@episode.test', 'platform_owner') RETURNING id")).rows[0]!.id;
    platformOwnerToken = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [platformOwnerToken, identity]);
  });

  const publish = async () => {
    await db.query(
      `INSERT INTO agent_versions (agent_id, version, display_name, agent_role, department, agent_group, department_color_role,
         identity_glyph_ref, allowed_tools, permission_scope, input_schema_version, output_schema_version, timeout_seconds,
         retry_max, cost_limit_micros, escalation_rule)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [
        contract.agent_id, contract.version, contract.display_name, contract.agent_role, contract.department, contract.agent_group,
        contract.department_color_role, contract.identity_glyph_ref, contract.allowed_tools, contract.permission_scope,
        contract.input_schema_version, contract.output_schema_version, contract.timeout_seconds, contract.retry_max,
        contract.cost_limit_micros, contract.escalation_rule,
      ],
    );
    await db.query("SELECT register_agent_tool($1, 'read_brief', 'customer', 'low', ARRAY['brief:read'], 'autonomous')", [platformOwnerToken]);
    await db.query("SELECT record_eval_score($1, 'brief_writer', 1, 'adversarial', 5, 5)", [platformOwnerToken]);
    await db.query('SELECT publish_agent_version($1, $2, $3)', [platformOwnerToken, contract.agent_id, contract.version]);
  };
  const start = async () =>
    (await db.query<{ id: string }>('SELECT start_agent_run($1, $2, $3, $4, $5) AS id', [writerToken, org, 'task-1', contract.agent_id, contract.version])).rows[0]!.id;
  const record = (run: string, type: string, payload: object, cost: number) =>
    db.query('SELECT record_agent_event($1, $2, $3, $4, $5::jsonb, $6)', [writerToken, org, run, type, JSON.stringify(payload), cost]);

  it('refuses to start a run from a draft version', async () => {
    await db.query(
      `INSERT INTO agent_versions (agent_id, version, display_name) VALUES ($1, $2, 'draft only')`,
      [contract.agent_id, contract.version],
    );
    await expect(db.query('SELECT start_agent_run($1, $2, $3, $4, $5)', [writerToken, org, 'task-1', contract.agent_id, contract.version])).rejects.toMatchObject({
      code: '55000',
    });
  });

  it('replays a run in order from stored events, with secret-looking fields redacted', async () => {
    await publish();
    const run = await start();
    await record(run, 'context_load', { items: 3 }, 0);
    await record(run, 'tool_call', { tool: 'read_brief', api_key: 'sk-live-123' }, 100);
    await record(run, 'output', { summary: 'done' }, 200);
    await db.query('SELECT finish_agent_run($1, $2, $3, $4)', [writerToken, org, run, 'completed']);

    const replay = await db.query<{ seq: number; event_type: string; payload: Record<string, unknown> }>(
      'SELECT seq, event_type, payload FROM replay_agent_run($1, $2, $3)',
      [writerToken, org, run],
    );
    expect(replay.rows.map((r) => r.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(replay.rows.map((r) => r.event_type)).toEqual(['start', 'context_load', 'tool_call', 'output', 'completion']);
    expect(replay.rows[2]!.payload).toEqual({ tool: 'read_brief', api_key: '[redacted]' });
  });

  it('stops and escalates a run that exceeds its cost limit, and refuses later events', async () => {
    await publish();
    const run = await start();
    await record(run, 'tool_call', { tool: 'read_brief' }, 600);
    await record(run, 'tool_call', { tool: 'read_brief' }, 600);

    const state = await db.query<{ status: string; stop_reason: string; escalated: boolean; cost_spent_micros: number }>(
      'SELECT status, stop_reason, escalated, cost_spent_micros::int AS cost_spent_micros FROM agent_task_runs WHERE id = $1',
      [run],
    );
    expect(state.rows[0]).toEqual({ status: 'failed', stop_reason: 'cost_limit_exceeded', escalated: true, cost_spent_micros: 1200 });
    await expect(record(run, 'output', {}, 0)).rejects.toMatchObject({ code: '55000' });
  });

  it('refuses events and a second finish once a run has ended', async () => {
    await publish();
    const run = await start();
    await db.query('SELECT finish_agent_run($1, $2, $3, $4)', [writerToken, org, run, 'completed']);
    await expect(record(run, 'output', {}, 0)).rejects.toMatchObject({ code: '55000' });
    await expect(db.query('SELECT finish_agent_run($1, $2, $3, $4)', [writerToken, org, run, 'failed'])).rejects.toMatchObject({ code: '55000' });
  });

  it('keeps replay within the organization and for agency roles only', async () => {
    await publish();
    const run = await start();
    await db.query('SELECT finish_agent_run($1, $2, $3, $4)', [writerToken, org, run, 'completed']);
    await expect(db.query('SELECT * FROM replay_agent_run($1, $2, $3)', [viewerToken, org, run])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT * FROM replay_agent_run($1, $2, $3)', [outsiderToken, org, run])).rejects.toMatchObject({ code: '42501' });
  });

  it('ends a run that is past its timeout, marks it escalated, and refuses the event', async () => {
    await publish();
    const run = await start();
    await db.query("UPDATE agent_task_runs SET started_at = now() - interval '1 day' WHERE id = $1", [run]);
    const result = await db.query<{ record_agent_event: number | null }>('SELECT record_agent_event($1, $2, $3, $4, $5::jsonb, $6) AS record_agent_event', [writerToken, org, run, 'tool_call', '{}', 0]);
    expect(result.rows[0]!.record_agent_event).toBeNull();
    const state = await db.query<{ status: string; stop_reason: string; escalated: boolean }>(
      'SELECT status, stop_reason, escalated FROM agent_task_runs WHERE id = $1',
      [run],
    );
    expect(state.rows[0]).toEqual({ status: 'failed', stop_reason: 'timeout', escalated: true });
  });

  it('redacts secret-looking keys at any depth, including inside arrays', async () => {
    await publish();
    const run = await start();
    await record(run, 'tool_call', { tool: 'read_brief', request: { headers: { Authorization: 'Bearer x' } }, steps: [{ db_password: 'p' }, { ok: 1 }] }, 0);
    const replay = await db.query<{ payload: Record<string, unknown> }>('SELECT payload FROM replay_agent_run($1, $2, $3) WHERE event_type = $4', [writerToken, org, run, 'tool_call']);
    expect(replay.rows[0]!.payload).toEqual({
      tool: 'read_brief',
      request: { headers: { Authorization: '[redacted]' } },
      steps: [{ db_password: '[redacted]' }, { ok: 1 }],
    });
  });

  it('sums cost per agent for agency roles, and refuses client viewers', async () => {
    await publish();
    const first = await start();
    await record(first, 'tool_call', { tool: 'read_brief' }, 100);
    await record(first, 'output', {}, 150);
    await db.query('SELECT finish_agent_run($1, $2, $3, $4)', [writerToken, org, first, 'completed']);
    const second = await start();
    await record(second, 'tool_call', { tool: 'read_brief' }, 1200);

    const summary = await db.query<{ agent_id: string; run_count: number; total_cost_micros: number; escalated_runs: number }>(
      'SELECT agent_id, run_count::int, total_cost_micros::int, escalated_runs::int FROM agent_cost_summary($1, $2)',
      [writerToken, org],
    );
    expect(summary.rows).toEqual([{ agent_id: 'brief_writer', run_count: 2, total_cost_micros: 1450, escalated_runs: 1 }]);
    await expect(db.query('SELECT * FROM agent_cost_summary($1, $2)', [viewerToken, org])).rejects.toMatchObject({ code: '42501' });
  });

  it('sweeps only overdue running runs, escalates them, and is limited to platform owners', async () => {
    await publish();
    const overdue = await start();
    const current = await start();
    await db.query("UPDATE agent_task_runs SET started_at = now() - interval '1 day' WHERE id = $1", [overdue]);

    await expect(db.query('SELECT sweep_timed_out_runs($1)', [writerToken])).rejects.toMatchObject({ code: '42501' });
    const swept = await db.query<{ sweep_timed_out_runs: number }>('SELECT sweep_timed_out_runs($1) AS sweep_timed_out_runs', [platformOwnerToken]);
    expect(swept.rows[0]!.sweep_timed_out_runs).toBe(1);

    const states = await db.query<{ id: string; status: string; stop_reason: string | null; escalated: boolean }>(
      'SELECT id, status, stop_reason, escalated FROM agent_task_runs ORDER BY started_at',
    );
    const byId = Object.fromEntries(states.rows.map((r) => [r.id, r]));
    expect(byId[overdue]).toEqual({ id: overdue, status: 'failed', stop_reason: 'timeout', escalated: true });
    expect(byId[current]).toEqual({ id: current, status: 'running', stop_reason: null, escalated: false });
  });
});
