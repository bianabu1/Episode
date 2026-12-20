import type { SqlClient } from '@episode/db';

export const SOURCE_KINDS = ['client_brief', 'asset_archive', 'brand_document', 'other'] as const;
export const OWNERSHIP_BASES = ['owned', 'licensed', 'client_provided'] as const;

export type SourceKind = (typeof SOURCE_KINDS)[number];
export type OwnershipBasis = (typeof OWNERSHIP_BASES)[number];

export interface ImportRecordInput {
  tokenHash: string;
  orgId: string;
  accountId: string;
  sourceKind: SourceKind;
  sourceLabel: string;
  ownershipBasis: OwnershipBasis;
  rightsHolder: string;
  rightsExpiresOn: string | null;
  provenance: Record<string, unknown>;
}

export interface ImportView {
  id: string;
  accountId: string;
  sourceKind: string;
  sourceLabel: string;
  ownershipBasis: string;
  rightsHolder: string;
  rightsExpiresOn: string | null;
  createdAt: Date;
}

interface ImportRow {
  id: string;
  account_id: string;
  source_kind: string;
  source_label: string;
  ownership_basis: string;
  rights_holder: string;
  rights_expires_on: Date | string | null;
  created_at: Date;
}

function toDateString(value: Date | string | null): string | null {
  if (value === null) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function toImportView(row: ImportRow): ImportView {
  return {
    id: row.id,
    accountId: row.account_id,
    sourceKind: row.source_kind,
    sourceLabel: row.source_label,
    ownershipBasis: row.ownership_basis,
    rightsHolder: row.rights_holder,
    rightsExpiresOn: toDateString(row.rights_expires_on),
    createdAt: new Date(row.created_at),
  };
}

// The store raises 42501 (no write role), P0002 (account not in org), 22023 (bad basis or expired rights).
export async function recordImport(client: SqlClient, input: ImportRecordInput): Promise<void> {
  await client.query('SELECT record_import($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)', [
    input.tokenHash,
    input.orgId,
    input.accountId,
    input.sourceKind,
    input.sourceLabel,
    input.ownershipBasis,
    input.rightsHolder,
    input.rightsExpiresOn,
    JSON.stringify(input.provenance),
  ]);
}

export async function listImports(
  client: SqlClient,
  input: { tokenHash: string; orgId: string }
): Promise<ImportView[]> {
  const result = await client.query<ImportRow>('SELECT * FROM list_imports($1, $2)', [
    input.tokenHash,
    input.orgId,
  ]);
  return result.rows.map(toImportView);
}
