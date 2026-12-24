import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-1203: negative access cases across the tenant functions. Each case asserts that an outsider, or a member without the role, is
// refused, and that a member of another organization sees nothing. Runs on the in-process database; the real PostgreSQL run covers
// row-level security for the same tables (packages/db/test/real-postgres.test.ts).

describe('negative access cases across tenant functions (EP-1203)', () => {
  let db: PGlite;
  let org: string;
  let otherOrg: string;
  let owner: string;
  let viewer: string;
  let outsider: string;
  let ownerToken: string;
  let viewerToken: string;
  let outsiderToken: string;
  let runId: string;
  let itemId: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };
  const userNamed = async (email: string) => (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('neg-a', 'A') RETURNING id")).rows[0]!.id;
    otherOrg = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('neg-b', 'B') RETURNING id")).rows[0]!.id;
    owner = await userNamed('neg-owner@example.com');
    viewer = await userNamed('neg-viewer@example.com');
    outsider = await userNamed('neg-outsider@example.com');
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'client_viewer')", [org, owner, viewer]);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [otherOrg, outsider]);
    ownerToken = await tokenFor(owner);
    viewerToken = await tokenFor(viewer);
    outsiderToken = await tokenFor(outsider);

    await db.query('SELECT record_credit_entry($1, $2, $3, $4, $5, $6, $7, $8)', [ownerToken, org, 'grant', 'purchased', 100, null, 'seed', 'neg-grant']);
    await db.query('SELECT record_provenance($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)', [
      ownerToken, org, 'asset-neg', 'task-neg', 'run-neg', 'p', 'm', 'prompt:neg', '{}', 1, 'commercial', null, [],
    ]);
    await db.query("SELECT publish_workflow_version($1, $2, $3, '{\"nodes\":[]}'::jsonb)", [ownerToken, org, 'neg-flow']);
    runId = (await db.query<{ start_workflow_run: string }>('SELECT start_workflow_run($1, $2, $3, $4) AS start_workflow_run', [ownerToken, org, 'neg-flow', 1])).rows[0]!.start_workflow_run;
    itemId = (await db.query<{ schedule_calendar_item: string }>("SELECT schedule_calendar_item($1, $2, 'web', 'post', '2026-06-01T09:00:00Z'::timestamptz) AS schedule_calendar_item", [ownerToken, org])).rows[0]!.schedule_calendar_item;
  });

  it('refuses an outsider every read of another organization\'s credits, provenance, calendar and runs', async () => {
    await expect(db.query('SELECT credit_available($1, $2, $3)', [outsiderToken, org, 'purchased'])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT * FROM trace_asset($1, $2, $3)', [outsiderToken, org, 'asset-neg'])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT * FROM calendar_for_channel($1, $2, $3)', [outsiderToken, org, 'web'])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT * FROM run_definition($1, $2, $3)', [outsiderToken, org, runId])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT consent_active($1, $2, $3, $4, $5)', [outsiderToken, org, 's', 'likeness', 'x'])).rejects.toMatchObject({ code: '42501' });
  });

  it('refuses an outsider every write to another organization\'s ledger, workflow, calendar and consent', async () => {
    await expect(db.query('SELECT record_credit_entry($1, $2, $3, $4, $5, $6, $7, $8)', [outsiderToken, org, 'grant', 'purchased', 5, null, 'x', 'o-1'])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query("SELECT publish_workflow_version($1, $2, $3, '{}'::jsonb)", [outsiderToken, org, 'neg-flow'])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query("SELECT schedule_calendar_item($1, $2, 'web', 'x', now())", [outsiderToken, org])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT grant_consent($1, $2, $3, $4, $5, now() + interval \'1 day\')', [outsiderToken, org, 's', 'voice', 'x'])).rejects.toMatchObject({ code: '42501' });
  });

  it('refuses a client viewer every write, though the viewer may read the balance', async () => {
    await expect(db.query('SELECT record_credit_entry($1, $2, $3, $4, $5, $6, $7, $8)', [viewerToken, org, 'grant', 'purchased', 5, null, 'x', 'v-1'])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT start_workflow_run($1, $2, $3, $4)', [viewerToken, org, 'neg-flow', 1])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT reschedule_calendar_item($1, $2, $3, now(), true)', [viewerToken, org, itemId])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT credit_available($1, $2, $3)', [viewerToken, org, 'purchased'])).resolves.toBeDefined();
  });

  it('shows a member of one organization nothing from the other organization', async () => {
    const otherRows = await db.query('SELECT * FROM calendar_for_channel($1, $2, $3)', [outsiderToken, otherOrg, 'web']);
    expect(otherRows.rows).toEqual([]);
    const otherRun = await db.query('SELECT * FROM run_definition($1, $2, $3)', [outsiderToken, otherOrg, runId]);
    expect(otherRun.rows).toEqual([]);
  });
});
