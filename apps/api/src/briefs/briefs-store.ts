import type { SqlClient } from '@episode/db';
import { z } from 'zod';
import { contentLanguageSchema } from '../content-language/content-language.ts';

// Client accounts and briefs (EP-0305). Input is validated here before it reaches
// the database. Authorization is enforced by the SQL functions in migration 0008,
// which resolve the caller from the session token.

const idSchema = z.uuid();
const nameSchema = z.string().trim().min(1).max(120);
const titleSchema = z.string().trim().min(1).max(200);
const sourceTextSchema = z.string().min(1).max(20000);
const notesSchema = z.string().trim().min(1).max(5000);

const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

export interface ClientAccount {
  accountId: string;
  name: string;
  createdAt: string;
}

export interface ClientBrief {
  briefId: string;
  title: string;
  originalText: string;
  contentLanguage: string;
  status: string;
  createdAt: string;
}

export interface AgencyBrief extends ClientBrief {
  submittedFrom: string;
  agencyNotes: string | null;
}

const toIso = (value: Date | string): string => new Date(value).toISOString();

export async function createClientAccount(db: SqlClient, input: { tokenHash: string; orgId: string; name: string }): Promise<string> {
  const parsed = z.object({ ...authContext, name: nameSchema }).parse(input);
  const result = await db.query<{ create_client_account: string }>(
    'SELECT create_client_account($1, $2, $3) AS create_client_account',
    [parsed.tokenHash, parsed.orgId, parsed.name],
  );
  return result.rows[0]!.create_client_account;
}

export async function listClientAccounts(db: SqlClient, input: { tokenHash: string; orgId: string }): Promise<ClientAccount[]> {
  const parsed = z.object(authContext).parse(input);
  const result = await db.query<{ account_id: string; name: string; created_at: Date | string }>(
    'SELECT account_id, name, created_at FROM list_client_accounts($1, $2)',
    [parsed.tokenHash, parsed.orgId],
  );
  return result.rows.map((row) => ({ accountId: row.account_id, name: row.name, createdAt: toIso(row.created_at) }));
}

/** A client submits a brief for an account they hold an accepted grant for. */
export async function submitClientBrief(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; accountId: string; title: string; originalText: string; contentLanguage: string },
): Promise<string> {
  const parsed = z
    .object({ ...authContext, accountId: idSchema, title: titleSchema, originalText: sourceTextSchema, contentLanguage: contentLanguageSchema })
    .parse(input);
  const result = await db.query<{ submit_client_brief: string }>(
    'SELECT submit_client_brief($1, $2, $3, $4, $5, $6) AS submit_client_brief',
    [parsed.tokenHash, parsed.orgId, parsed.accountId, parsed.title, parsed.originalText, parsed.contentLanguage],
  );
  return result.rows[0]!.submit_client_brief;
}

/** An agency member records a brief on a client's behalf, with optional internal notes. */
export async function submitAgencyBrief(
  db: SqlClient,
  input: {
    tokenHash: string;
    orgId: string;
    accountId: string;
    title: string;
    originalText: string;
    contentLanguage: string;
    agencyNotes?: string;
  },
): Promise<string> {
  const parsed = z
    .object({
      ...authContext,
      accountId: idSchema,
      title: titleSchema,
      originalText: sourceTextSchema,
      contentLanguage: contentLanguageSchema,
      agencyNotes: notesSchema.optional(),
    })
    .parse(input);
  const result = await db.query<{ submit_agency_brief: string }>(
    'SELECT submit_agency_brief($1, $2, $3, $4, $5, $6, $7) AS submit_agency_brief',
    [
      parsed.tokenHash,
      parsed.orgId,
      parsed.accountId,
      parsed.title,
      parsed.originalText,
      parsed.contentLanguage,
      parsed.agencyNotes ?? null,
    ],
  );
  return result.rows[0]!.submit_agency_brief;
}

type BriefRow = {
  brief_id: string;
  title: string;
  original_text: string;
  content_language: string;
  status: string;
  created_at: Date | string;
};

/** Client view. The database function never returns agency notes or internal fields. */
export async function listBriefsForClient(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; accountId: string },
): Promise<ClientBrief[]> {
  const parsed = z.object({ ...authContext, accountId: idSchema }).parse(input);
  const result = await db.query<BriefRow>(
    'SELECT brief_id, title, original_text, content_language, status, created_at FROM list_briefs_client($1, $2, $3)',
    [parsed.tokenHash, parsed.orgId, parsed.accountId],
  );
  return result.rows.map(toClientBrief);
}

/** Agency view, including internal notes. */
export async function listBriefsForAgency(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; accountId: string },
): Promise<AgencyBrief[]> {
  const parsed = z.object({ ...authContext, accountId: idSchema }).parse(input);
  const result = await db.query<BriefRow & { submitted_from: string; agency_notes: string | null }>(
    `SELECT brief_id, submitted_from, title, original_text, content_language, agency_notes, status, created_at
       FROM list_briefs_agency($1, $2, $3)`,
    [parsed.tokenHash, parsed.orgId, parsed.accountId],
  );
  return result.rows.map((row) => ({
    ...toClientBrief(row),
    submittedFrom: row.submitted_from,
    agencyNotes: row.agency_notes,
  }));
}

/** Converts a submitted brief into a campaign. A brief can be converted only once. */
export async function convertBriefToCampaign(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; briefId: string; title: string },
): Promise<string> {
  const parsed = z.object({ ...authContext, briefId: idSchema, title: titleSchema }).parse(input);
  const result = await db.query<{ convert_brief_to_campaign: string }>(
    'SELECT convert_brief_to_campaign($1, $2, $3, $4) AS convert_brief_to_campaign',
    [parsed.tokenHash, parsed.orgId, parsed.briefId, parsed.title],
  );
  return result.rows[0]!.convert_brief_to_campaign;
}

function toClientBrief(row: BriefRow): ClientBrief {
  return {
    briefId: row.brief_id,
    title: row.title,
    originalText: row.original_text,
    contentLanguage: row.content_language,
    status: row.status,
    createdAt: toIso(row.created_at),
  };
}
