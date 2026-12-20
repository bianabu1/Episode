import type { SqlClient } from '@episode/db';
import { z } from 'zod';
import { ASSET_TYPE_KEY_PATTERN, type AssetMetadata } from './asset-types.ts';

// Asset store (EP-0307, extended by EP-0317). Input is validated here; authorization, version
// checks, and the completed-scan gate on downloads live in the SQL functions in migrations 0010/0020.

const idSchema = z.uuid();
const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

export const ASSET_KINDS = ['image', 'video', 'document'] as const;
export const RIGHTS_STATUSES = ['owned', 'licensed', 'client_supplied', 'unknown'] as const;
export const ASSET_RELATIONS = ['uses', 'pairs_with', 'variant_of', 'part_of'] as const;

export interface AssetListFilters {
  assetType?: string;
  tag?: string;
  query?: string;
}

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
  assetType: string;
  metadata: AssetMetadata;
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
  asset_type: string;
  metadata: AssetMetadata | null;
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
  assetType: string;
  metadata: AssetMetadata;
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
  assetType: z.string().regex(ASSET_TYPE_KEY_PATTERN),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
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

export async function assetWriteAllowed(
  db: SqlClient,
  input: { tokenHash: string; orgId: string }
): Promise<boolean> {
  const parsed = z.object(authContext).parse(input);
  const result = await db.query<{ asset_write_allowed: boolean }>(
    'SELECT asset_write_allowed($1, $2) AS asset_write_allowed',
    [parsed.tokenHash, parsed.orgId]
  );
  return result.rows[0]!.asset_write_allowed === true;
}

export async function createAsset(db: SqlClient, input: NewAssetInput): Promise<string> {
  const parsed = newAssetSchema.parse(input);
  const version = versionSchema.parse(input.version);
  const result = await db.query<{ create_asset: string }>(
    'SELECT create_asset($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) AS create_asset',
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
      parsed.assetType,
      JSON.stringify(parsed.metadata),
    ]
  );
  return result.rows[0]!.create_asset;
}

export async function addAssetVersion(
  db: SqlClient,
  input: {
    tokenHash: string;
    orgId: string;
    assetId: string;
    expectedVersion: number;
    version: AssetVersionInput;
  }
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
    ]
  );
  return result.rows[0]!.add_asset_version;
}

const toIso = (value: Date | string): string => new Date(value).toISOString();

export async function listAssets(
  db: SqlClient,
  input: { tokenHash: string; orgId: string } & AssetListFilters
): Promise<AssetListItem[]> {
  const parsed = z
    .object({
      ...authContext,
      assetType: z.string().regex(ASSET_TYPE_KEY_PATTERN).optional(),
      tag: z.string().min(1).max(40).optional(),
      query: z.string().min(1).max(200).optional(),
    })
    .parse(input);
  const result = await db.query<AssetListRow>(
    `SELECT id, folder, title, kind, asset_type, metadata, tags, rights_status, status, current_version, updated_at
       FROM list_assets($1, $2, $3, $4, $5)`,
    [parsed.tokenHash, parsed.orgId, parsed.assetType ?? null, parsed.tag ?? null, parsed.query ?? null]
  );
  return result.rows.map((row) => ({
    assetId: row.id,
    folder: row.folder,
    title: row.title,
    kind: row.kind,
    assetType: row.asset_type,
    metadata: row.metadata ?? {},
    tags: row.tags,
    rightsStatus: row.rights_status,
    status: row.status,
    currentVersion: row.current_version,
    updatedAt: toIso(row.updated_at),
  }));
}

export async function getAssetVersionForDownload(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; assetId: string; versionId: string }
): Promise<AssetDownload> {
  const parsed = z.object({ ...authContext, assetId: idSchema, versionId: idSchema }).parse(input);
  const result = await db.query<DownloadRow>(
    'SELECT storage_key, content_type, byte_size, sha256, title FROM get_asset_version_for_download($1, $2, $3, $4)',
    [parsed.tokenHash, parsed.orgId, parsed.assetId, parsed.versionId]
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

export interface AssetRelationship {
  fromAssetId: string;
  toAssetId: string;
  relation: (typeof ASSET_RELATIONS)[number];
  createdAt: string;
}

export interface AssetUsageEvent {
  id: string;
  version: number;
  context: string;
  usedAt: string;
}

type RelationshipRow = {
  from_asset_id: string;
  to_asset_id: string;
  relation: string;
  created_at: Date | string;
};

type UsageRow = { id: string; version: number; context: string; used_at: Date | string };

export async function setAssetRelationship(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; fromAssetId: string; toAssetId: string; relation: string }
): Promise<void> {
  const parsed = z
    .object({
      ...authContext,
      fromAssetId: idSchema,
      toAssetId: idSchema,
      relation: z.enum(ASSET_RELATIONS),
    })
    .parse(input);
  await db.query('SELECT set_asset_relationship($1, $2, $3, $4, $5)', [
    parsed.tokenHash,
    parsed.orgId,
    parsed.fromAssetId,
    parsed.toAssetId,
    parsed.relation,
  ]);
}

export async function listAssetRelationships(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; assetId: string }
): Promise<AssetRelationship[]> {
  const parsed = z.object({ ...authContext, assetId: idSchema }).parse(input);
  const result = await db.query<RelationshipRow>(
    'SELECT from_asset_id, to_asset_id, relation, created_at FROM list_asset_relationships($1, $2, $3)',
    [parsed.tokenHash, parsed.orgId, parsed.assetId]
  );
  return result.rows.map((row) => ({
    fromAssetId: row.from_asset_id,
    toAssetId: row.to_asset_id,
    relation: row.relation as AssetRelationship['relation'],
    createdAt: toIso(row.created_at),
  }));
}

export async function recordAssetUsage(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; assetId: string; context: string }
): Promise<string> {
  const parsed = z
    .object({ ...authContext, assetId: idSchema, context: z.string().trim().min(1).max(200) })
    .parse(input);
  const result = await db.query<{ record_asset_usage: string }>(
    'SELECT record_asset_usage($1, $2, $3, $4) AS record_asset_usage',
    [parsed.tokenHash, parsed.orgId, parsed.assetId, parsed.context]
  );
  return result.rows[0]!.record_asset_usage;
}

export async function listAssetUsage(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; assetId: string }
): Promise<AssetUsageEvent[]> {
  const parsed = z.object({ ...authContext, assetId: idSchema }).parse(input);
  const result = await db.query<UsageRow>(
    'SELECT id, version, context, used_at FROM list_asset_usage($1, $2, $3)',
    [parsed.tokenHash, parsed.orgId, parsed.assetId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    version: Number(row.version),
    context: row.context,
    usedAt: toIso(row.used_at),
  }));
}

export interface AssetDuplicateMatch {
  assetId: string;
  title: string;
  assetType: string;
  status: string;
  currentVersion: number;
  createdAt: string;
}

type DuplicateRow = {
  id: string;
  title: string;
  asset_type: string;
  status: string;
  current_version: number;
  created_at: Date | string;
};

export const SHA256_PATTERN = /^[0-9a-f]{64}$/;

// Read-only duplicate warning (EP-0318). The hash is computed by the client before upload.
export async function findAssetsBySha256(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; sha256: string }
): Promise<AssetDuplicateMatch[]> {
  const parsed = z.object({ ...authContext, sha256: z.string().regex(SHA256_PATTERN) }).parse(input);
  const result = await db.query<DuplicateRow>(
    'SELECT id, title, asset_type, status, current_version, created_at FROM find_assets_by_sha256($1, $2, $3)',
    [parsed.tokenHash, parsed.orgId, parsed.sha256]
  );
  return result.rows.map((row) => ({
    assetId: row.id,
    title: row.title,
    assetType: row.asset_type,
    status: row.status,
    currentVersion: Number(row.current_version),
    createdAt: toIso(row.created_at),
  }));
}

export async function archiveAsset(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; assetId: string }
): Promise<void> {
  const parsed = z.object({ ...authContext, assetId: idSchema }).parse(input);
  await db.query('SELECT archive_asset($1, $2, $3)', [parsed.tokenHash, parsed.orgId, parsed.assetId]);
}
