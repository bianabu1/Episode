import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClientAccount } from '../src/briefs/briefs-store.ts';
import {
  createCampaign,
  getCampaign,
  listCampaigns,
  transitionCampaign,
  updateCampaign,
} from '../src/campaigns/campaigns-store.ts';
import type { CampaignFields } from '../src/campaigns/campaign-schema.ts';

describe('campaigns', () => {
  let db: PGlite;
  let orgA: string;
  let orgB: string;
  let owner: string;
  let creative: string;
  let teamMember: string;
  let finance: string;
  let clientUser: string;
  let outsider: string;
  let ownerToken: string;
  let creativeToken: string;
  let teamToken: string;
  let financeToken: string;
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

  const fields = (overrides: Partial<CampaignFields> = {}): CampaignFields => ({
    title: 'Spring launch',
    objective: 'Grow sign-ups',
    strategy: 'Lead with video on short-form platforms',
    platforms: ['instagram', 'tiktok'],
    budgetCents: 500000,
    budgetCurrency: 'USD',
    startsOn: '2030-03-01',
    endsOn: '2030-03-31',
    contentLanguage: 'en-US',
    ...overrides,
  });

  const create = (token = creativeToken, overrides: Partial<CampaignFields> = {}) =>
    createCampaign(db, { tokenHash: token, orgId: orgA, accountId: account, ...fields(overrides) });

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgA = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id")).rows[0]!.id;
    orgB = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-b', 'B') RETURNING id")).rows[0]!.id;
    owner = await insertUser('owner@example.com');
    creative = await insertUser('creative@example.com');
    teamMember = await insertUser('team@example.com');
    finance = await insertUser('finance@example.com');
    clientUser = await insertUser('client@example.com');
    outsider = await insertUser('outsider@example.com');
    await db.query(
      `INSERT INTO memberships (org_id, user_id, role) VALUES
         ($1, $2, 'organization_owner'), ($1, $3, 'creative_manager'),
         ($1, $4, 'team_member'), ($1, $5, 'finance_manager'), ($1, $6, 'client_viewer')`,
      [orgA, owner, creative, teamMember, finance, clientUser],
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [orgB, outsider]);
    ownerToken = await tokenFor(owner);
    creativeToken = await tokenFor(creative);
    teamToken = await tokenFor(teamMember);
    financeToken = await tokenFor(finance);
    clientToken = await tokenFor(clientUser);
    outsiderToken = await tokenFor(outsider);
    account = await createClientAccount(db, { tokenHash: ownerToken, orgId: orgA, name: 'Acme Retail' });
  });

  afterEach(async () => {
    await db.close();
  });

  it('creates a draft owned by the creator and reads it back with normalised fields', async () => {
    const id = await create(creativeToken, { platforms: ['tiktok', 'instagram', 'tiktok'] });
    const campaign = await getCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id });
    expect(campaign).toMatchObject({
      campaignId: id,
      accountId: account,
      briefId: null,
      status: 'draft',
      version: 1,
      budgetCents: 500000,
      startsOn: '2030-03-01',
      endsOn: '2030-03-31',
      platforms: ['tiktok', 'instagram'],
    });
    expect(campaign.ownerId).toBeTruthy();
  });

  it('refuses creation by a finance manager and by a client viewer', async () => {
    await expect(create(financeToken)).rejects.toThrow(/not authorized to create campaigns/);
    await expect(create(clientToken)).rejects.toThrow(/not authorized/);
  });

  it('hides campaigns and accounts from other organizations', async () => {
    const id = await create();
    await expect(getCampaign(db, { tokenHash: outsiderToken, orgId: orgB, campaignId: id })).rejects.toThrow(/campaign not found/);
    await expect(getCampaign(db, { tokenHash: creativeToken, orgId: orgB, campaignId: id })).rejects.toThrow(/not authorized/);
    expect(await listCampaigns(db, { tokenHash: outsiderToken, orgId: orgB })).toEqual([]);
    await expect(create(outsiderToken)).rejects.toThrow(/not authorized|account not found/);
  });

  it('filters the list by status and by title search', async () => {
    const launch = await create(creativeToken, { title: 'Spring launch' });
    await create(creativeToken, { title: 'Autumn push' });
    await transitionCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: launch, expectedVersion: 1, to: 'in_review' });

    const inReview = await listCampaigns(db, { tokenHash: creativeToken, orgId: orgA, status: 'in_review' });
    expect(inReview.map((item) => item.title)).toEqual(['Spring launch']);
    const searched = await listCampaigns(db, { tokenHash: creativeToken, orgId: orgA, search: 'AUTUMN' });
    expect(searched.map((item) => item.title)).toEqual(['Autumn push']);
  });

  it('rejects a stale version so two editors cannot overwrite each other', async () => {
    const id = await create();
    const version = await updateCampaign(db, {
      tokenHash: creativeToken,
      orgId: orgA,
      campaignId: id,
      expectedVersion: 1,
      ...fields({ title: 'Spring launch v2' }),
    });
    expect(version).toBe(2);
    await expect(
      updateCampaign(db, { tokenHash: ownerToken, orgId: orgA, campaignId: id, expectedVersion: 1, ...fields({ title: 'Lost update' }) }),
    ).rejects.toThrow(/changed by someone else/);
  });

  it('sends approved content back to draft when it changes, but keeps approval for an unchanged save', async () => {
    const id = await create();
    await transitionCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id, expectedVersion: 1, to: 'in_review' });
    await transitionCampaign(db, { tokenHash: ownerToken, orgId: orgA, campaignId: id, expectedVersion: 2, to: 'approved' });

    await updateCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id, expectedVersion: 3, ...fields() });
    expect((await getCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id })).status).toBe('approved');

    await updateCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id, expectedVersion: 4, ...fields({ budgetCents: 600000 }) });
    const after = await getCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id });
    expect(after.status).toBe('draft');
    expect(after.version).toBe(5);
  });

  it('does not let the person who requested review approve it, and does let a different manager approve', async () => {
    const id = await create();
    await transitionCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id, expectedVersion: 1, to: 'in_review' });
    await expect(
      transitionCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id, expectedVersion: 2, to: 'approved' }),
    ).rejects.toThrow(/cannot approve/);
    await expect(
      transitionCampaign(db, { tokenHash: teamToken, orgId: orgA, campaignId: id, expectedVersion: 2, to: 'approved' }),
    ).rejects.toThrow(/not authorized to approve/);
    expect(await transitionCampaign(db, { tokenHash: ownerToken, orgId: orgA, campaignId: id, expectedVersion: 2, to: 'approved' })).toBe(3);
  });

  it('rejects status moves that skip the lifecycle', async () => {
    const id = await create();
    await expect(
      transitionCampaign(db, { tokenHash: ownerToken, orgId: orgA, campaignId: id, expectedVersion: 1, to: 'active' }),
    ).rejects.toThrow(/invalid status transition from draft to active/);
  });

  it('makes completed campaigns read-only', async () => {
    const id = await create();
    await transitionCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id, expectedVersion: 1, to: 'in_review' });
    await transitionCampaign(db, { tokenHash: ownerToken, orgId: orgA, campaignId: id, expectedVersion: 2, to: 'approved' });
    await transitionCampaign(db, { tokenHash: ownerToken, orgId: orgA, campaignId: id, expectedVersion: 3, to: 'active' });
    await transitionCampaign(db, { tokenHash: ownerToken, orgId: orgA, campaignId: id, expectedVersion: 4, to: 'completed' });
    await expect(
      updateCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id, expectedVersion: 5, ...fields({ title: 'Edit' }) }),
    ).rejects.toThrow(/read-only/);
    await expect(
      transitionCampaign(db, { tokenHash: ownerToken, orgId: orgA, campaignId: id, expectedVersion: 5, to: 'active' }),
    ).rejects.toThrow(/read-only/);
  });

  it('requires the owner to be an agency member', async () => {
    const id = await create();
    await expect(
      updateCampaign(db, { tokenHash: creativeToken, orgId: orgA, campaignId: id, expectedVersion: 1, ownerId: clientUser, ...fields() }),
    ).rejects.toThrow(/owner must be an agency member/);
  });

  it('blocks changes to where a campaign belongs, even from direct SQL', async () => {
    const id = await create();
    const other = await createClientAccount(db, { tokenHash: ownerToken, orgId: orgA, name: 'Other client' });
    await expect(db.query('UPDATE campaigns SET account_id = $1 WHERE id = $2', [other, id])).rejects.toThrow(/immutable/);
  });

  it('validates input before it reaches the database', async () => {
    await expect(create(creativeToken, { platforms: ['myspace' as never] })).rejects.toThrow();
    await expect(create(creativeToken, { startsOn: '2030-03-10', endsOn: '2030-03-01' })).rejects.toThrow(/endsOn must not be before/);
    await expect(create(creativeToken, { startsOn: '2030-02-30' })).rejects.toThrow(/real calendar date/);
    await expect(create(creativeToken, { budgetCurrency: 'usd' })).rejects.toThrow();
  });
});
