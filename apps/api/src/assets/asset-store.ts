import type { SqlClient } from '@episode/db';
import { z } from 'zod';

// Asset store (EP-0307). Input is validated here; authorization, version checks,
// and the completed-scan gate on downloads live in the SQL functions in migration 0010.

const idSchema = z.uuid();
const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

export const ASSET_KINDS = ['image', 'video', 'document'] as const;
export const RIGHTS_STATUSES = ['owned', 'licensed', 'client_supplied', 'unknown'] as const;

export interface AssetVersionInput {
  versionId: string;
  storageKey: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  scanStatus: 'pending' | 'clean';
}

export interface AssetListItem {
  assetId: string;
  folder: string;
  title: string;
  kind: string;
  tags: string[];
  rightsStatus: string;
  status: string;
  currentVersion: number;
  updatedAt: string;
}

export interface AssetDownload {
  storageKey: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  title: string;
}

type AssetListRow = {
  id: string;
  folder: string;
  title: string;
  kind: string;
  tags: string[];
  rights_status: string;
  status: string;
  current_version: number;
  updated_at: Date | string;
};

type DownloadRow = {
  storage_key: string;
  content_type: string;
  byte_size: string | number;
  sha256: string;
  title: string;
};

export interface NewAssetInput {
  tokenHash: string;
  orgId: string;
  assetId: string;
  folder: string;
  title: string;
  kind: (typeof ASSET_KINDS)[number];
  tags: string[];
  rightsStatus: (typeof RIGHTS_STATUSES)[number];
  version: AssetVersionInput;
}

const newAssetSchema = z.object({
  ...authContext,
  assetId: idSchema,
  folder: z.string().max(120),
  title: z.string().min(1).max(200),
  kind: z.enum(ASSET_KINDS),
  tags: z.array(z.string().min(1).max(40)).max(20),
  rightsStatus: z.enum(RIGHTS_STATUSES),
});

const versionSchema = z.object({
  versionId: idSchema,
  storageKey: z.string().min(1).max(300),
  contentType: z.string().min(1).max(100),
  byteSize: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  scanStatus: z.enum(['pending', 'clean']),
});

export async function assetWriteAllowed(db: SqlClient, input: { tokenHash: string; orgId: string }): Promise<boolean> {
  const parsed = z.object(authContext).parse(input);
  const result = await db.query<{ asset_write_allowed: boolean }>(
    'SELECT asset_write_allowed($1, $2) AS asset_write_allowed',
    [parsed.tokenHash, parsed.orgId],
  );
  return result.rows[0]!.asset_write_allowed === true;
}

export async function createAsset(db: SqlClient, input: NewAssetInput): Promise<string> {
  const parsed = newAssetSchema.parse(input);
  const version = versionSchema.parse(input.version);
  const result = await db.query<{ create_asset: string }>(
    'SELECT create_asset($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) AS create_asset',
    [
      parsed.tokenHash,
      parsed.orgId,
      parsed.assetId,
      version.versionId,
      parsed.folder,
      parsed.title,
      parsed.kind,
      parsed.tags,
      parsed.rightsStatus,
      version.storageKey,
      version.contentType,
      version.byteSize,
      version.sha256,
      version.scanStatus,
    ],
  );
  return result.rows[0]!.create_asset;
}

export async function addAssetVersion(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; assetId: string; expectedVersion: number; version: AssetVersionInput },
): Promise<number> {
  const parsed = z
    .object({ ...authContext, assetId: idSchema, expectedVersion: z.number().int().min(1) })
    .parse(input);
  const version = versionSchema.parse(input.version);
  const result = await db.query<{ add_asset_version: number }>(
    'SELECT add_asset_version($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) AS add_asset_version',
    [
      parsed.tokenHash,
      parsed.orgId,
      parsed.assetId,
      parsed.expectedVersion,
      version.versionId,
      version.storageKey,
      version.contentType,
      version.byteSize,
      version.sha256,
      version.scanStatus,
    ],
  );
  return result.rows[0]!.add_asset_version;
}

const toIso = (value: Date | string): string => new Date(value).toISOString();

export async function listAssets(db: SqlClient, input: { tokenHash: string; orgId: string }): Promise<AssetListItem[]> {
  const parsed = z.object(authContext).parse(input);
  const result = await db.query<AssetListRow>(
    'SELECT id, folder, title, kind, tags, rights_status, status, current_version, updated_at FROM list_assets($1, $2)',
    [parsed.tokenHash, parsed.orgId],
  );
  return result.rows.map((row) => ({
    assetId: row.id,
    folder: row.folder,
    title: row.title,
    kind: row.kind,
    tags: row.tags,
    rightsStatus: row.rights_status,
    status: row.status,
    currentVersion: row.current_version,
    updatedAt: toIso(row.updated_at),
  }));
}

export async function getAssetVersionForDownload(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; assetId: string; versionId: string },
): Promise<AssetDownload> {
  const parsed = z.object({ ...authContext, assetId: idSchema, versionId: idSchema }).parse(input);
  const result = await db.query<DownloadRow>(
    'SELECT storage_key, content_type, byte_size, sha256, title FROM get_asset_version_for_download($1, $2, $3, $4)',
    [parsed.tokenHash, parsed.orgId, parsed.assetId, parsed.versionId],
  );
  const row = result.rows[0]!;
  return {
    storageKey: row.storage_key,
    contentType: row.content_type,
    byteSize: Number(row.byte_size),
    sha256: row.sha256,
    title: row.title,
  };
}
