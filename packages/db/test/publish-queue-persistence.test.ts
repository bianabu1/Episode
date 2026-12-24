import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// Item 3 and item 4 (database part): publish moves are allowed only along the transitions; publishing moves the linked calendar item;
// a post cannot be published without the platform id; a finished agent run keeps its status.

describe('publish queue and terminal agent runs (EP-0802, EP-0503)', () => {
  let db: PGlite;
  let org: string;
  let member: string;
  let memberToken: string;
  let viewerToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('pub-a', 'A') RETURNING id")).rows[0]!.id;
    member = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('pub-owner@example.com', 'x') RETURNING id")).rows[0]!.id;
    const viewer = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('pub-viewer@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'client_viewer')", [org, member, viewer]);
    memberToken = await tokenFor(member);
    viewerToken = await tokenFor(viewer);
  });

  const addPost = async (calendar: string | null = null) =>
    (await db.query<{ publish_queue_add: string }>('SELECT publish_queue_add($1, $2, $3, $4, $5::uuid) AS publish_queue_add', [memberToken, org, 'instagram', 'Spring post', calendar])).rows[0]!.publish_queue_add;
  const move = (id: string, to: string, reason: string | null = null, platformId: string | null = null) =>
    db.query('SELECT publish_queue_move($1, $2, $3, $4, $5, $6)', [memberToken, org, id, to, reason, platformId]);

  it('moves a post along the allowed path to publication, and refuses a skipped step', async () => {
    const id = await addPost();
    await expect(move(id, 'scheduled')).rejects.toMatchObject({ code: '55000' });
    await move(id, 'awaiting_approval');
    await move(id, 'scheduled');
    await move(id, 'published', null, 'pp-9');
    await expect(move(id, 'draft')).rejects.toMatchObject({ code: '55000' });
  });

  it('refuses publication without the platform post id, and a block without a reason', async () => {
    const id = await addPost();
    await move(id, 'awaiting_approval');
    await move(id, 'scheduled');
    await expect(move(id, 'published', null, null)).rejects.toMatchObject({ code: '23514' });
    await expect(move(id, 'failed', '   ')).rejects.toMatchObject({ code: '22023' });
  });

  it('marks the linked calendar item published when the post is published', async () => {
    const cal = (await db.query<{ schedule_calendar_item: string }>("SELECT schedule_calendar_item($1, $2, 'instagram', 'Spring', '2026-06-02T10:00:00Z'::timestamptz) AS schedule_calendar_item", [memberToken, org])).rows[0]!.schedule_calendar_item;
    const id = await addPost(cal);
    await move(id, 'awaiting_approval');
    await move(id, 'scheduled');
    await move(id, 'published', null, 'pp-10');
    const state = await db.query<{ state: string }>('SELECT state FROM calendar_items WHERE id = $1', [cal]);
    expect(state.rows[0]!.state).toBe('published');
  });

  it('lets only writers queue a post', async () => {
    await expect(db.query('SELECT publish_queue_add($1, $2, $3, $4, NULL)', [viewerToken, org, 'x', 'y'])).rejects.toMatchObject({ code: '42501' });
  });

  it('keeps a finished agent run\'s status fixed', async () => {
    await db.query("INSERT INTO agent_versions (agent_id, version, display_name) VALUES ('brief_agent', 1, 'Brief')");
    const run = await db.query<{ id: string }>(
      "INSERT INTO agent_task_runs (org_id, task_ref, agent_id, agent_version, status, ended_at, cost_limit_micros, timeout_seconds, started_by, run_state) VALUES ($1, 'task-1', 'brief_agent', 1, 'completed', now(), 100, 60, $2, 'COMPLETED') RETURNING id",
      [org, member],
    );
    await expect(db.query("UPDATE agent_task_runs SET status = 'running', ended_at = NULL WHERE id = $1", [run.rows[0]!.id])).rejects.toMatchObject({ code: '55000' });
  });
});
