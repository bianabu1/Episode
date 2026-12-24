import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0505: a Team Leader's change request is stored against the run and attempt it sends back. Writers record it, the history is
// returned in attempt order, records cannot be changed, and another organization sees nothing.

describe('team leader change requests (EP-0505)', () => {
  let db: PGlite;
  let org: string;
  let otherOrg: string;
  let leader: string;
  let outsider: string;
  let leaderToken: string;
  let outsiderToken: string;
  let runId: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('cr-a', 'A') RETURNING id")).rows[0]!.id;
    otherOrg = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('cr-b', 'B') RETURNING id")).rows[0]!.id;
    leader = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('leader@example.com', 'x') RETURNING id")).rows[0]!.id;
    outsider = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('cr-outsider@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [org, leader]);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [otherOrg, outsider]);
    leaderToken = await tokenFor(leader);
    outsiderToken = await tokenFor(outsider);
    await db.query("INSERT INTO agent_versions (agent_id, version, display_name) VALUES ('creative_writer', 1, 'Writer')");
    runId = (
      await db.query<{ id: string }>(
        "INSERT INTO agent_task_runs (org_id, task_ref, agent_id, agent_version, cost_limit_micros, timeout_seconds, started_by) VALUES ($1, 'task-1', 'creative_writer', 1, 1000, 60, $2) RETURNING id",
        [org, leader],
      )
    ).rows[0]!.id;
  });

  const record = (token: string, org_: string, attempt: number, criteria: string[], reason: string) =>
    db.query('SELECT record_change_request($1, $2, $3, $4, $5::text[], $6)', [token, org_, runId, attempt, criteria, reason]);

  it('stores each change request against its attempt and returns the history in order', async () => {
    await record(leaderToken, org, 2, ['tone matches brief'], 'Second draft still uses the old tone.');
    await record(leaderToken, org, 1, ['word count', 'call to action'], 'First draft is too long and has no call to action.');
    const history = await db.query<{ attempt: number; unmet_criteria: string[]; reason: string }>(
      'SELECT attempt, unmet_criteria, reason FROM change_request_history($1, $2, $3)',
      [leaderToken, org, runId],
    );
    expect(history.rows.map((r) => r.attempt)).toEqual([1, 2]);
    expect(history.rows[0]!.unmet_criteria).toEqual(['word count', 'call to action']);
  });

  it('refuses a request with no reason, and a second request for the same attempt', async () => {
    await expect(record(leaderToken, org, 1, ['x'], '   ')).rejects.toMatchObject({ code: '23514' });
    await record(leaderToken, org, 1, ['x'], 'Reason given.');
    await expect(record(leaderToken, org, 1, ['x'], 'Again.')).rejects.toMatchObject({ code: '23505' });
  });

  it('cannot be changed or deleted after it is recorded', async () => {
    await record(leaderToken, org, 1, ['x'], 'Reason given.');
    await expect(db.query("UPDATE agent_change_requests SET reason = 'changed'")).rejects.toMatchObject({ code: '55000' });
    await expect(db.query('DELETE FROM agent_change_requests')).rejects.toMatchObject({ code: '55000' });
  });

  it('shows nothing to another organization, and refuses a request for a run it does not own', async () => {
    await record(leaderToken, org, 1, ['x'], 'Reason given.');
    const seen = await db.query('SELECT attempt FROM change_request_history($1, $2, $3)', [outsiderToken, otherOrg, runId]);
    expect(seen.rows).toHaveLength(0);
    await expect(db.query('SELECT record_change_request($1, $2, $3, 1, ARRAY[\'x\'], \'y\')', [outsiderToken, otherOrg, runId])).rejects.toMatchObject({ code: 'P0002' });
  });
});
