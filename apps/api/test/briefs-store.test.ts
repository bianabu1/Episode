import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  convertBriefToCampaign,
  createClientAccount,
  listBriefsForAgency,
  listBriefsForClient,
  listClientAccounts,
  submitAgencyBrief,
  submitClientBrief,
} from '../src/briefs/briefs-store.ts';

describe('client accounts and briefs', () => {
  let db: PGlite;
  let orgA: string;
  let orgB: string;
  let owner: string;
  let creative: string;
  let teamMember: string;
  let clientUser: string;
  let outsider: string;
  let ownerToken: string;
  let creativeToken: string;
  let teamToken: string;
  let clientToken: string;
  let outsiderToken: string;
  let account: string;

  const insertUser = async (email: string): Promise<string> =>
    (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgA = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id")).rows[0]!.id;
    orgB = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-b', 'B') RETURNING id")).rows[0]!.id;
    owner = await insertUser('owner@example.com');
    creative = await insertUser('creative@example.com');
    teamMember = await insertUser('team@example.com');
    clientUser = await insertUser('client@example.com');
    outsider = await insertUser('outsider@example.com');
    await db.query(
      `INSERT INTO memberships (org_id, user_id, role) VALUES
         ($1, $2, 'organization_owner'), ($1, $3, 'creative_manager'), ($1, $4, 'team_member')`,
      [orgA, owner, creative, teamMember],
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [orgB, outsider]);
    ownerToken = await tokenFor(owner);
    creativeToken = await tokenFor(creative);
    teamToken = await tokenFor(teamMember);
    clientToken = await tokenFor(clientUser);
    outsiderToken = await tokenFor(outsider);
    account = await createClientAccount(db, { tokenHash: ownerToken, orgId: orgA, name: 'Acme Retail' });
  });

  afterEach(async () => {
    await db.close();
  });

  const grantClient = async (accountId: string = account): Promise<void> => {
    const grant = (
      await db.query<{ grant_id: string }>(
        `SELECT grant_client_access($1, $2, $3, $4, now() + interval '1 day') AS grant_id`,
        [ownerToken, orgA, clientUser, accountId],
      )
    ).rows[0]!.grant_id;
    await db.query('SELECT accept_client_grant($1, $2)', [clientToken, grant]);
  };

  const clientBrief = (title = 'Spring sale', text = 'Launch the spring sale for retailers.') =>
    submitClientBrief(db, { tokenHash: clientToken, orgId: orgA, accountId: account, title, originalText: text, contentLanguage: 'en-US' });

  it('lets agency members create and list client accounts', async () => {
    const accounts = await listClientAccounts(db, { tokenHash: creativeToken, orgId: orgA });
    expect(accounts.map((item) => item.name)).toEqual(['Acme Retail']);
  });

  it('refuses account creation from a team member who is not a manager', async () => {
    await expect(createClientAccount(db, { tokenHash: teamToken, orgId: orgA, name: 'Nope' })).rejects.toThrow(/not authorized/);
  });

  it('hides account listings from other organizations and from ungranted clients', async () => {
    await expect(listClientAccounts(db, { tokenHash: outsiderToken, orgId: orgA })).rejects.toThrow(/not authorized/);
    await expect(listClientAccounts(db, { tokenHash: clientToken, orgId: orgA })).rejects.toThrow(/not authorized/);
  });

  it('refuses a client brief when the client has no accepted grant for the account', async () => {
    await expect(clientBrief()).rejects.toThrow(/not authorized/);
    await expect(listBriefsForClient(db, { tokenHash: clientToken, orgId: orgA, accountId: account })).rejects.toThrow(/not authorized/);
  });

  it('lets a granted client submit and list briefs without agency notes', async () => {
    await grantClient();
    await clientBrief();
    const briefs = await listBriefsForClient(db, { tokenHash: clientToken, orgId: orgA, accountId: account });
    expect(briefs).toHaveLength(1);
    expect(briefs[0]).toMatchObject({ title: 'Spring sale', contentLanguage: 'en-US', status: 'submitted' });
    expect(Object.keys(briefs[0]!)).not.toContain('agencyNotes');
    expect(Object.keys(briefs[0]!)).not.toContain('submittedBy');
  });

  it('shows agency notes to agency members only', async () => {
    await submitAgencyBrief(db, {
      tokenHash: creativeToken,
      orgId: orgA,
      accountId: account,
      title: 'Autumn push',
      originalText: 'Autumn collection push.',
      contentLanguage: 'en-US',
      agencyNotes: 'Budget is tight; keep it to one channel.',
    });
    const agency = await listBriefsForAgency(db, { tokenHash: creativeToken, orgId: orgA, accountId: account });
    expect(agency[0]?.agencyNotes).toBe('Budget is tight; keep it to one channel.');
    expect(agency[0]?.submittedFrom).toBe('agency');

    await grantClient();
    const client = await listBriefsForClient(db, { tokenHash: clientToken, orgId: orgA, accountId: account });
    expect(client.map((item) => item.title)).toEqual(['Autumn push']);
    expect(JSON.stringify(client)).not.toContain('Budget is tight');
  });

  it('refuses agency brief submission from a client viewer and for an unknown account', async () => {
    await expect(
      submitAgencyBrief(db, { tokenHash: clientToken, orgId: orgA, accountId: account, title: 'x', originalText: 'x', contentLanguage: 'en-US' }),
    ).rejects.toThrow(/not authorized/);
    await expect(
      submitAgencyBrief(db, {
        tokenHash: creativeToken,
        orgId: orgA,
        accountId: '00000000-0000-4000-8000-000000000000',
        title: 'x',
        originalText: 'x',
        contentLanguage: 'en-US',
      }),
    ).rejects.toThrow(/not found/);
  });

  it('rejects an invalid content language before it reaches the database', async () => {
    await grantClient();
    await expect(
      submitClientBrief(db, { tokenHash: clientToken, orgId: orgA, accountId: account, title: 'x', originalText: 'x', contentLanguage: 'en-us' }),
    ).rejects.toThrow();
    const rows = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM briefs');
    expect(rows.rows[0]?.n).toBe(0);
  });

  it('converts a submitted brief into one campaign and records an audit entry', async () => {
    await grantClient();
    await clientBrief();
    const brief = (await db.query<{ id: string }>('SELECT id FROM briefs LIMIT 1')).rows[0]!.id;

    const campaignId = await convertBriefToCampaign(db, { tokenHash: creativeToken, orgId: orgA, briefId: brief, title: 'Spring sale campaign' });
    const campaign = await db.query<{ content_language: string; brief_id: string }>(
      'SELECT content_language, brief_id FROM campaigns WHERE id = $1',
      [campaignId],
    );
    expect(campaign.rows[0]).toEqual({ content_language: 'en-US', brief_id: brief });

    const status = await db.query<{ status: string }>('SELECT status FROM briefs WHERE id = $1', [brief]);
    expect(status.rows[0]?.status).toBe('converted');
    const audit = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM audit_log WHERE action = 'brief.converted' AND org_id = $1", [orgA]);
    expect(audit.rows[0]?.n).toBe(1);
  });

  it('refuses a second conversion of the same brief', async () => {
    await grantClient();
    await clientBrief();
    const brief = (await db.query<{ id: string }>('SELECT id FROM briefs LIMIT 1')).rows[0]!.id;
    await convertBriefToCampaign(db, { tokenHash: creativeToken, orgId: orgA, briefId: brief, title: 'First' });
    await expect(convertBriefToCampaign(db, { tokenHash: ownerToken, orgId: orgA, briefId: brief, title: 'Second' })).rejects.toThrow(/not awaiting/);
    const count = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM campaigns');
    expect(count.rows[0]?.n).toBe(1);
  });

  it('refuses conversion from a team member or a client', async () => {
    await grantClient();
    await clientBrief();
    const brief = (await db.query<{ id: string }>('SELECT id FROM briefs LIMIT 1')).rows[0]!.id;
    await expect(convertBriefToCampaign(db, { tokenHash: teamToken, orgId: orgA, briefId: brief, title: 'x' })).rejects.toThrow(/not authorized/);
    await expect(convertBriefToCampaign(db, { tokenHash: clientToken, orgId: orgA, briefId: brief, title: 'x' })).rejects.toThrow(/not authorized/);
  });

  it('keeps the original text and language immutable after submission', async () => {
    await grantClient();
    await clientBrief();
    await expect(db.query("UPDATE briefs SET original_text = 'rewritten by an agency'")).rejects.toThrow(/immutable/);
    await expect(db.query("UPDATE briefs SET content_language = 'he-IL'")).rejects.toThrow(/immutable/);
  });

  it('keeps agency notes immutable after submission', async () => {
    await submitAgencyBrief(db, {
      tokenHash: creativeToken,
      orgId: orgA,
      accountId: account,
      title: 'Autumn push',
      originalText: 'Autumn collection push.',
      contentLanguage: 'en-US',
      agencyNotes: 'Internal only.',
    });
    await expect(db.query("UPDATE briefs SET agency_notes = 'edited'")).rejects.toThrow(/immutable/);
  });

  it('never lets a converted brief return to submitted, and never deletes briefs', async () => {
    await grantClient();
    await clientBrief();
    const brief = (await db.query<{ id: string }>('SELECT id FROM briefs LIMIT 1')).rows[0]!.id;
    await convertBriefToCampaign(db, { tokenHash: creativeToken, orgId: orgA, briefId: brief, title: 'Campaign' });
    await expect(db.query("UPDATE briefs SET status = 'submitted', converted_at = NULL")).rejects.toThrow(/cannot change status/);
    await expect(db.query('DELETE FROM briefs')).rejects.toThrow(/cannot be deleted/);
  });

  it('refuses a grant on another organization account, so a client cannot file under it', async () => {
    const accountInOrgB = await createClientAccount(db, { tokenHash: outsiderToken, orgId: orgB, name: 'Other agency client' });
    await expect(
      db.query(
        `SELECT grant_client_access($1, $2, $3, $4, now() + interval '1 day')`,
        [ownerToken, orgA, clientUser, accountInOrgB],
      ),
    ).rejects.toThrow(/not found/);
    await expect(
      submitClientBrief(db, { tokenHash: clientToken, orgId: orgA, accountId: accountInOrgB, title: 'x', originalText: 'x', contentLanguage: 'en-US' }),
    ).rejects.toThrow(/not authorized/);
  });

  it('does not grant the brief functions to PUBLIC', async () => {
    const result = await db.query<{ granted: boolean }>(
      "SELECT has_function_privilege('public', 'convert_brief_to_campaign(text, uuid, uuid, text)', 'EXECUTE') AS granted",
    );
    expect(result.rows[0]?.granted).toBe(false);
  });
});
