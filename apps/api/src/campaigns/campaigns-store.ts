import type { SqlClient } from '@episode/db';
import { z } from 'zod';
import {
  campaignFieldsSchema,
  campaignListFilterSchema,
  campaignStatusSchema,
  type CampaignFields,
} from './campaign-schema.ts';

// Campaign store (EP-0306). Input is validated here; authorization, version checks,
// lifecycle rules and audit happen in the SQL functions in migration 0009.

const idSchema = z.uuid();
const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

export interface Campaign {
  campaignId: string;
  accountId: string;
  briefId: string | null;
  title: string;
  objective: string | null;
  strategy: string | null;
  platforms: string[];
  budgetCents: number | null;
  budgetCurrency: string;
  startsOn: string | null;
  endsOn: string | null;
  contentLanguage: string;
  status: string;
  ownerId: string;
  version: number;
  updatedAt: string;
}

export interface CampaignListFilter {
  status?: string | null;
  ownerId?: string | null;
  accountId?: string | null;
  search?: string | null;
}

type CampaignRow = {
  id: string;
  account_id: string;
  brief_id: string | null;
  title: string;
  objective: string | null;
  strategy: string | null;
  platforms: string[];
  budget_cents: string | number | null;
  budget_currency: string;
  starts_on: Date | string | null;
  ends_on: Date | string | null;
  content_language: string;
  status: string;
  owner_id: string;
  version: number;
  updated_at: Date | string;
};

const toIso = (value: Date | string): string => new Date(value).toISOString();

// PGlite and pg return dates in different shapes depending on settings; keep the YYYY-MM-DD form.
const toDateOnly = (value: Date | string | null): string | null => {
  if (value === null) return null;
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
};

const toCampaign = (row: CampaignRow): Campaign => ({
  campaignId: row.id,
  accountId: row.account_id,
  briefId: row.brief_id,
  title: row.title,
  objective: row.objective,
  strategy: row.strategy,
  platforms: row.platforms,
  budgetCents: row.budget_cents === null ? null : Number(row.budget_cents),
  budgetCurrency: row.budget_currency,
  startsOn: toDateOnly(row.starts_on),
  endsOn: toDateOnly(row.ends_on),
  contentLanguage: row.content_language,
  status: row.status,
  ownerId: row.owner_id,
  version: row.version,
  updatedAt: toIso(row.updated_at),
});

const CAMPAIGN_COLUMNS = `id, account_id, brief_id, title, objective, strategy, platforms, budget_cents, budget_currency,
  starts_on, ends_on, content_language, status, owner_id, version, updated_at`;

function fieldParams(fields: CampaignFields): unknown[] {
  return [
    fields.title,
    fields.objective ?? null,
    fields.strategy ?? null,
    fields.platforms,
    fields.budgetCents ?? null,
    fields.budgetCurrency,
    fields.startsOn ?? null,
    fields.endsOn ?? null,
    fields.contentLanguage,
  ];
}

export async function createCampaign(
  db: SqlClient,
  input: CampaignFields & { tokenHash: string; orgId: string; accountId: string },
): Promise<string> {
  const { tokenHash, orgId, accountId, ...rest } = input;
  const parsed = z.object({ ...authContext, accountId: idSchema }).parse({ tokenHash, orgId, accountId });
  const fields = campaignFieldsSchema.parse(rest);
  const result = await db.query<{ create_campaign: string }>(
    'SELECT create_campaign($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) AS create_campaign',
    [parsed.tokenHash, parsed.orgId, parsed.accountId, ...fieldParams(fields)],
  );
  return result.rows[0]!.create_campaign;
}

export async function listCampaigns(
  db: SqlClient,
  input: { tokenHash: string; orgId: string } & CampaignListFilter,
): Promise<Campaign[]> {
  const parsed = z.object({ ...authContext, ...campaignListFilterSchema.shape }).parse(input);
  const result = await db.query<CampaignRow>(
    `SELECT ${CAMPAIGN_COLUMNS} FROM list_campaigns($1, $2, $3, $4, $5, $6)`,
    [parsed.tokenHash, parsed.orgId, parsed.status ?? null, parsed.ownerId ?? null, parsed.accountId ?? null, parsed.search ?? null],
  );
  return result.rows.map(toCampaign);
}

export async function getCampaign(db: SqlClient, input: { tokenHash: string; orgId: string; campaignId: string }): Promise<Campaign> {
  const parsed = z.object({ ...authContext, campaignId: idSchema }).parse(input);
  const result = await db.query<CampaignRow>(`SELECT ${CAMPAIGN_COLUMNS} FROM get_campaign($1, $2, $3)`, [
    parsed.tokenHash,
    parsed.orgId,
    parsed.campaignId,
  ]);
  return toCampaign(result.rows[0]!);
}

/** Saves edits. Pass the version you read; a stale version is rejected with P0409. */
export async function updateCampaign(
  db: SqlClient,
  input: CampaignFields & { tokenHash: string; orgId: string; campaignId: string; expectedVersion: number; ownerId?: string | null },
): Promise<number> {
  const { tokenHash, orgId, campaignId, expectedVersion, ownerId, ...rest } = input;
  const parsed = z
    .object({
      ...authContext,
      campaignId: idSchema,
      expectedVersion: z.number().int().min(1),
      ownerId: idSchema.nullish(),
    })
    .parse({ tokenHash, orgId, campaignId, expectedVersion, ownerId });
  const fields = campaignFieldsSchema.parse(rest);
  const result = await db.query<{ update_campaign: number }>(
    'SELECT update_campaign($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) AS update_campaign',
    [
      parsed.tokenHash,
      parsed.orgId,
      parsed.campaignId,
      parsed.expectedVersion,
      ...fieldParams(fields),
      parsed.ownerId ?? null,
    ],
  );
  return Number(result.rows[0]!.update_campaign);
}

/** Moves a campaign to another status. Pass the version you read; a stale version is rejected. */
export async function transitionCampaign(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; campaignId: string; expectedVersion: number; to: string },
): Promise<number> {
  const parsed = z
    .object({
      ...authContext,
      campaignId: idSchema,
      expectedVersion: z.number().int().min(1),
      to: campaignStatusSchema,
    })
    .parse(input);
  const result = await db.query<{ transition_campaign: number }>(
    'SELECT transition_campaign($1, $2, $3, $4, $5) AS transition_campaign',
    [parsed.tokenHash, parsed.orgId, parsed.campaignId, parsed.expectedVersion, parsed.to],
  );
  return Number(result.rows[0]!.transition_campaign);
}
