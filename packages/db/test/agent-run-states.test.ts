import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0503: a run follows the agent state machine. Legal moves succeed, illegal moves and moves out of a terminal state are refused,
// and status always matches the state.

describe('agent run state machine in the database (EP-0503)', () => {
  let db: PGlite;
  let runId: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    const org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('state-a', 'A') RETURNING id")).rows[0]!.id;
    const user = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('state@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO agent_versions (agent_id, version, display_name) VALUES ('brief_agent', 1, 'Brief')");
    runId = (
      await db.query<{ id: string }>(
        "INSERT INTO agent_task_runs (org_id, task_ref, agent_id, agent_version, cost_limit_micros, timeout_seconds, started_by) VALUES ($1, 'task-1', 'brief_agent', 1, 1000, 60, $2) RETURNING id",
        [org, user],
      )
    ).rows[0]!.id;
  });

  const setState = (to: string) => db.query('UPDATE agent_task_runs SET run_state = $1 WHERE id = $2', [to, runId]);
  const read = async () =>
    (await db.query<{ run_state: string; status: string; ended_at: Date | null }>('SELECT run_state, status, ended_at FROM agent_task_runs WHERE id = $1', [runId])).rows[0]!;

  it('starts in RUNNING with status running and no end time', async () => {
    expect(await read()).toMatchObject({ run_state: 'RUNNING', status: 'running', ended_at: null });
  });

  it('follows a legal path through approval and tool waits to completion', async () => {
    await setState('WAITING_APPROVAL');
    await setState('RUNNING');
    await setState('WAITING_TOOL');
    await setState('RUNNING');
    await setState('COMPLETED');
    expect(await read()).toMatchObject({ run_state: 'COMPLETED', status: 'completed' });
    expect((await read()).ended_at).not.toBeNull();
  });

  it('refuses an edge the state machine does not allow', async () => {
    await expect(setState('ASSIGNED')).rejects.toMatchObject({ code: '55000' });
    expect((await read()).run_state).toBe('RUNNING');
  });

  it('refuses any move out of a terminal state', async () => {
    await setState('COMPLETED');
    await expect(setState('RUNNING')).rejects.toMatchObject({ code: '55000' });
    expect((await read()).run_state).toBe('COMPLETED');
  });

  it('sets the state when only the status changes, and refuses a status the machine cannot reach', async () => {
    await db.query("UPDATE agent_task_runs SET status = 'failed', stop_reason = 'timeout', escalated = true WHERE id = $1", [runId]);
    expect(await read()).toMatchObject({ run_state: 'FAILED', status: 'failed' });

    const second = (
      await db.query<{ id: string }>(
        "INSERT INTO agent_task_runs (org_id, task_ref, agent_id, agent_version, cost_limit_micros, timeout_seconds, started_by, run_state) SELECT org_id, 'task-2', 'brief_agent', 1, 1000, 60, started_by, 'CANCEL_REQUESTED' FROM agent_task_runs WHERE id = $1 RETURNING id",
        [runId],
      )
    ).rows[0]!;
    await expect(db.query("UPDATE agent_task_runs SET status = 'failed' WHERE id = $1", [second.id])).rejects.toMatchObject({ code: '55000' });
  });
});
