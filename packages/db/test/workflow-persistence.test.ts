import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0701 and EP-0702 on the database: a published version is immutable, a new publish is a new version, and a run stays on the
// version it started on.

describe('persistent workflow versions and runs (EP-0701, EP-0702)', () => {
  let db: PGlite;
  let org: string;
  let other: string;
  let member: string;
  let outsider: string;
  let memberToken: string;
  let outsiderToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };
  const userNamed = async (email: string) => (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('wf-a', 'A') RETURNING id")).rows[0]!.id;
    other = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('wf-b', 'B') RETURNING id")).rows[0]!.id;
    member = await userNamed('wf-owner@example.com');
    outsider = await userNamed('wf-outsider@example.com');
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [org, member]);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [other, outsider]);
    memberToken = await tokenFor(member);
    outsiderToken = await tokenFor(outsider);
  });

  const publish = (definition: object) =>
    db.query<{ publish_workflow_version: number }>('SELECT publish_workflow_version($1, $2, $3, $4::jsonb) AS publish_workflow_version', [memberToken, org, 'launch', JSON.stringify(definition)]);

  it('publishes a new version each time, and never changes an earlier one', async () => {
    expect((await publish({ nodes: ['brief'] })).rows[0]!.publish_workflow_version).toBe(1);
    expect((await publish({ nodes: ['brief', 'produce'] })).rows[0]!.publish_workflow_version).toBe(2);
    await expect(db.query("UPDATE workflow_versions SET definition = '{}'::jsonb")).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('DELETE FROM workflow_versions')).rejects.toMatchObject({ code: '42501' });
  });

  it('keeps a run on the version it started on, even after a later publish', async () => {
    await publish({ nodes: ['brief'] });
    const run = await db.query<{ start_workflow_run: string }>('SELECT start_workflow_run($1, $2, $3, $4) AS start_workflow_run', [memberToken, org, 'launch', 1]);
    await publish({ nodes: ['brief', 'produce'] });
    const pinned = await db.query<{ version: number; definition: { nodes: string[] } }>('SELECT version, definition FROM run_definition($1, $2, $3)', [memberToken, org, run.rows[0]!.start_workflow_run]);
    expect(pinned.rows[0]!.version).toBe(1);
    expect(pinned.rows[0]!.definition.nodes).toEqual(['brief']);
  });

  it('refuses a run on a version that was never published, and refuses outsiders', async () => {
    await publish({ nodes: ['brief'] });
    await expect(db.query('SELECT start_workflow_run($1, $2, $3, $4)', [memberToken, org, 'launch', 9])).rejects.toMatchObject({ code: '23503' });
    await expect(db.query('SELECT publish_workflow_version($1, $2, $3, $4::jsonb)', [outsiderToken, org, 'launch', '{}'])).rejects.toMatchObject({ code: '42501' });
  });

  it('does not show one organization\'s run to another', async () => {
    await publish({ nodes: ['brief'] });
    const run = await db.query<{ start_workflow_run: string }>('SELECT start_workflow_run($1, $2, $3, $4) AS start_workflow_run', [memberToken, org, 'launch', 1]);
    await expect(db.query('SELECT * FROM run_definition($1, $2, $3)', [outsiderToken, other, run.rows[0]!.start_workflow_run])).resolves.toMatchObject({ rows: [] });
  });
});
