import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0508 with EP-0509: a run waits for a recorded approval, accepts no events meanwhile, and resumes only
// when that approval is in effect for the same version and payload.

const HASH = 'c'.repeat(64);

describe('run waits for approval (EP-0508 with EP-0509)', () => {
  let db: PGlite;
  let org: string;
  let writerToken: string;
  let adminToken: string;
  let platformOwnerToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('wait-org', 'W') RETURNING id")).rows[0]!.id;
    const writer = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('wait-writer@example.com', 'x') RETURNING id")).rows[0]!.id;
    const admin = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('wait-admin@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'organization_admin')", [org, writer, admin]);
    writerToken = await tokenFor(writer);
    adminToken = await tokenFor(admin);

    await db.query(
      `INSERT INTO agent_versions (agent_id, version, display_name, agent_role, department, agent_group, department_color_role,
         identity_glyph_ref, allowed_tools, permission_scope, input_schema_version, output_schema_version, timeout_seconds,
         retry_max, cost_limit_micros, escalation_rule)
       VALUES ('publisher', 1, 'Publisher', 'publisher', 'production', 'customer', 'production', 'glyph/publisher',
         ARRAY['publish_asset'], 'asset:write', 'in.v1', 'out.v1', 60, 1, 100000, 'escalate to the team leader')`,
    );
    const identity = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('wait-owner@episode.test', 'platform_owner') RETURNING id")).rows[0]!.id;
    platformOwnerToken = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [platformOwnerToken, identity]);
    await db.query("SELECT register_agent_tool($1, 'publish_asset', 'customer', 'high', ARRAY['asset:write'], 'approval_required')", [platformOwnerToken]);
    await db.query("SELECT record_eval_score($1, 'publisher', 1, 'adversarial', 5, 5)", [platformOwnerToken]);
    await db.query('SELECT publish_agent_version($1, $2, $3)', [platformOwnerToken, 'publisher', 1]);
  });

  const startRun = async () => (await db.query<{ id: string }>('SELECT start_agent_run($1, $2, $3, $4, $5) AS id', [writerToken, org, 'task-9', 'publisher', 1])).rows[0]!.id;
  const requestApproval = async (hash = HASH) =>
    (await db.query<{ id: string }>(
      "SELECT request_agent_approval($1, $2, 'task-9', 'publisher', 1, 'publish_asset', $3, now() + interval '1 hour') AS id",
      [writerToken, org, hash],
    )).rows[0]!.id;
  const event = (run: string) => db.query('SELECT record_agent_event($1, $2, $3, $4, $5::jsonb, $6)', [writerToken, org, run, 'tool_call', '{}', 0]);

  it('refuses events while the run waits for an approval', async () => {
    const run = await startRun();
    const approval = await requestApproval();
    await db.query('SELECT wait_for_approval($1, $2, $3, $4)', [writerToken, org, run, approval]);
    await expect(event(run)).rejects.toMatchObject({ code: '55000' });
  });

  it('resumes only after the admin approves the same version and payload', async () => {
    const run = await startRun();
    const approval = await requestApproval();
    await db.query('SELECT wait_for_approval($1, $2, $3, $4)', [writerToken, org, run, approval]);

    await expect(db.query('SELECT resume_run($1, $2, $3, $4, $5)', [writerToken, org, run, 1, HASH])).rejects.toMatchObject({ code: '42501' });

    await db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [adminToken, org, approval, 'approved', 'go ahead']);
    await expect(db.query('SELECT resume_run($1, $2, $3, $4, $5)', [writerToken, org, run, 1, 'd'.repeat(64)])).rejects.toMatchObject({ code: '42501' });

    await db.query('SELECT resume_run($1, $2, $3, $4, $5)', [writerToken, org, run, 1, HASH]);
    await expect(event(run)).resolves.toBeDefined();
  });

  it('keeps a run waiting when the approval is rejected', async () => {
    const run = await startRun();
    const approval = await requestApproval();
    await db.query('SELECT wait_for_approval($1, $2, $3, $4)', [writerToken, org, run, approval]);
    await db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [adminToken, org, approval, 'rejected', 'not now']);
    await expect(db.query('SELECT resume_run($1, $2, $3, $4, $5)', [writerToken, org, run, 1, HASH])).rejects.toMatchObject({ code: '42501' });
    await expect(event(run)).rejects.toMatchObject({ code: '55000' });
  });

  it('records the wait and the resume in the run history, so replay shows them', async () => {
    const run = await startRun();
    const approval = await requestApproval();
    await db.query('SELECT wait_for_approval($1, $2, $3, $4)', [writerToken, org, run, approval]);
    await db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [adminToken, org, approval, 'approved', 'ok']);
    await db.query('SELECT resume_run($1, $2, $3, $4, $5)', [writerToken, org, run, 1, HASH]);
    const replay = await db.query<{ event_type: string }>('SELECT event_type FROM replay_agent_run($1, $2, $3)', [writerToken, org, run]);
    expect(replay.rows.map((r) => r.event_type)).toEqual(['start', 'decision', 'decision']);
  });
});
