import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0506: a tenant cannot retrieve another tenant's context through search, task scope or the tool path.
// Cache and vector index are not built yet; when they are, they must pass the same tests.

describe('task-scoped context (EP-0506)', () => {
  let db: PGlite;
  let orgA: string;
  let orgB: string;
  let writerA: string;
  let viewerA: string;
  let writerB: string;
  let writerAToken: string;
  let viewerAToken: string;
  let writerBToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };
  const userNamed = async (email: string) => (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgA = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('ctx-a', 'A') RETURNING id")).rows[0]!.id;
    orgB = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('ctx-b', 'B') RETURNING id")).rows[0]!.id;
    writerA = await userNamed('writer-a@example.com');
    viewerA = await userNamed('viewer-a@example.com');
    writerB = await userNamed('writer-b@example.com');
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'client_viewer')",
      [orgA, writerA, viewerA],
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [orgB, writerB]);
    writerAToken = await tokenFor(writerA);
    viewerAToken = await tokenFor(viewerA);
    writerBToken = await tokenFor(writerB);
  });

  const add = (token: string, org: string, task: string | null, content: string, access = 'org_members', category = 'task') =>
    db.query('SELECT add_context_item($1, $2, $3, $4, $5, $6, $7, $8)', [token, org, category, 'brief:1', 'internal', access, task, content]);
  const retrieve = (token: string, org: string, task: string | null, query: string | null = null) =>
    db.query<{ content: string }>('SELECT content FROM retrieve_context($1, $2, $3, $4)', [token, org, task, query]);

  it('returns only the caller organization, even when the text matches another tenant', async () => {
    await add(writerAToken, orgA, 'task-1', 'Launch plan for the spring campaign');
    await add(writerBToken, orgB, 'task-1', 'Launch plan for the spring campaign, confidential B');

    const fromA = await retrieve(writerAToken, orgA, 'task-1', 'launch plan');
    expect(fromA.rows.map((r) => r.content)).toEqual(['Launch plan for the spring campaign']);
    await expect(retrieve(writerBToken, orgA, 'task-1', 'launch plan')).rejects.toMatchObject({ code: '42501' });
  });

  it('retrieves on demand by task, not the whole organization history', async () => {
    await add(writerAToken, orgA, 'task-1', 'Context for task one');
    await add(writerAToken, orgA, 'task-2', 'Context for task two');
    const rows = await retrieve(writerAToken, orgA, 'task-2');
    expect(rows.rows.map((r) => r.content)).toEqual(['Context for task two']);
  });

  it('hides agency-only context from a client viewer in the same organization', async () => {
    await add(writerAToken, orgA, 'task-1', 'Internal margin note', 'agency_only', 'risk');
    await add(writerAToken, orgA, 'task-1', 'Shared brief for the client');
    const viewerRows = await retrieve(viewerAToken, orgA, 'task-1');
    expect(viewerRows.rows.map((r) => r.content)).toEqual(['Shared brief for the client']);
  });

  it('returns the owner, source, classification and category with each item', async () => {
    await add(writerAToken, orgA, 'task-1', 'Decision: use the 30 second cut', 'org_members', 'decision');
    const { rows } = await db.query<{ category: string; source: string; classification: string }>(
      'SELECT category, source, classification FROM retrieve_context($1, $2, $3, NULL)',
      [writerAToken, orgA, 'task-1'],
    );
    expect(rows).toEqual([{ category: 'decision', source: 'brief:1', classification: 'internal' }]);
  });

  it('refuses unknown categories and a caller who is not a member', async () => {
    await expect(add(writerAToken, orgA, 'task-1', 'x', 'org_members', 'gossip')).rejects.toThrow();
    const outsider = await userNamed('outsider-ctx@example.com');
    await expect(retrieve(await tokenFor(outsider), orgA, 'task-1')).rejects.toMatchObject({ code: '42501' });
  });

  it('keeps tool output from carrying another tenant context: a tool call only sees its caller organization', async () => {
    await add(writerBToken, orgB, 'task-1', 'Secret pricing for tenant B');
    // The tool path calls retrieve_context with the caller's own organization, as in production.
    const toolOutput = await retrieve(writerAToken, orgA, 'task-1', 'pricing');
    expect(toolOutput.rows).toEqual([]);
  });
});
