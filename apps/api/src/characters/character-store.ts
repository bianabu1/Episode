import type { SqlClient } from '@episode/db';
import { z } from 'zod';

// Character profile store (EP-0320). Input is validated here; authorization, version checks, and
// reference checks live in the SQL functions in migration 0022.

const idSchema = z.uuid();
const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

const MAX_REFERENCES = 20;
const MAX_APPEARANCE_JSON = 4000;
const MAX_OUTFITS_JSON = 8000;

export interface CharacterOutfit {
  name: string;
  description: string;
}

export type CharacterAppearance = Record<string, string>;

export interface CharacterVersionInput {
  description: string;
  appearance: CharacterAppearance;
  outfits: CharacterOutfit[];
  referenceAssetIds: string[];
}

export interface CharacterProfileListItem {
  profileId: string;
  name: string;
  series: string;
  currentVersion: number;
  updatedAt: string;
}

export interface CharacterVersion extends CharacterVersionInput {
  version: number;
  createdAt: string;
}

export interface CharacterUse {
  useId: string;
  profileVersion: number;
  context: string;
  usedAt: string;
}

const versionSchema = z.object({
  description: z.string().max(500),
  appearance: z
    .record(z.string().trim().min(1).max(40), z.string().max(120))
    .refine((value) => Object.keys(value).length <= 20, { message: 'Too many appearance fields.' })
    .refine((value) => JSON.stringify(value).length <= MAX_APPEARANCE_JSON, {
      message: 'Appearance is too large.',
    }),
  outfits: z
    .array(z.object({ name: z.string().trim().min(1).max(60), description: z.string().max(200) }).strict())
    .max(20)
    .refine((value) => JSON.stringify(value).length <= MAX_OUTFITS_JSON, { message: 'Outfits are too large.' }),
  referenceAssetIds: z.array(idSchema).max(MAX_REFERENCES),
});

const createSchema = z.object({
  ...authContext,
  name: z.string().trim().min(1).max(120),
  series: z.string().trim().max(120),
  ...versionSchema.shape,
});

const newVersionSchema = z.object({
  ...authContext,
  profileId: idSchema,
  expectedVersion: z.number().int().min(1),
  ...versionSchema.shape,
});

type ProfileListRow = {
  id: string;
  name: string;
  series: string;
  current_version: number;
  updated_at: Date | string;
};

type VersionRow = {
  version: number;
  description: string;
  appearance: CharacterAppearance | null;
  outfits: CharacterOutfit[] | null;
  reference_asset_ids: string[];
  created_at: Date | string;
};

type UseRow = { id: string; profile_version: number; context: string; used_at: Date | string };

const toIso = (value: Date | string): string => new Date(value).toISOString();

export async function createCharacterProfile(
  db: SqlClient,
  input: z.input<typeof createSchema>
): Promise<string> {
  const data = createSchema.parse(input);
  const result = await db.query<{ id: string }>(
    'SELECT create_character_profile($1, $2, $3, $4, $5, $6, $7, $8) AS id',
    [
      data.tokenHash,
      data.orgId,
      data.name,
      data.series,
      data.description,
      JSON.stringify(data.appearance),
      JSON.stringify(data.outfits),
      data.referenceAssetIds,
    ]
  );
  return result.rows[0]!.id;
}

export async function addCharacterProfileVersion(
  db: SqlClient,
  input: z.input<typeof newVersionSchema>
): Promise<number> {
  const data = newVersionSchema.parse(input);
  const result = await db.query<{ version: number }>(
    'SELECT add_character_profile_version($1, $2, $3, $4, $5, $6, $7, $8) AS version',
    [
      data.tokenHash,
      data.orgId,
      data.profileId,
      data.expectedVersion,
      data.description,
      JSON.stringify(data.appearance),
      JSON.stringify(data.outfits),
      data.referenceAssetIds,
    ]
  );
  return Number(result.rows[0]!.version);
}

export async function listCharacterProfiles(
  db: SqlClient,
  input: { tokenHash: string; orgId: string }
): Promise<CharacterProfileListItem[]> {
  const data = z.object(authContext).parse(input);
  const result = await db.query<ProfileListRow>(
    'SELECT id, name, series, current_version, updated_at FROM list_character_profiles($1, $2)',
    [data.tokenHash, data.orgId]
  );
  return result.rows.map((row) => ({
    profileId: row.id,
    name: row.name,
    series: row.series,
    currentVersion: Number(row.current_version),
    updatedAt: toIso(row.updated_at),
  }));
}

export async function listCharacterProfileVersions(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; profileId: string }
): Promise<CharacterVersion[]> {
  const data = z.object({ ...authContext, profileId: idSchema }).parse(input);
  const result = await db.query<VersionRow>(
    'SELECT version, description, appearance, outfits, reference_asset_ids, created_at FROM list_character_profile_versions($1, $2, $3)',
    [data.tokenHash, data.orgId, data.profileId]
  );
  return result.rows.map((row) => ({
    version: Number(row.version),
    description: row.description,
    appearance: row.appearance ?? {},
    outfits: row.outfits ?? [],
    referenceAssetIds: row.reference_asset_ids,
    createdAt: toIso(row.created_at),
  }));
}

export async function recordCharacterUse(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; profileId: string; profileVersion: number; context: string }
): Promise<string> {
  const data = z
    .object({
      ...authContext,
      profileId: idSchema,
      profileVersion: z.number().int().min(1),
      context: z.string().trim().min(1).max(200),
    })
    .parse(input);
  const result = await db.query<{ id: string }>(
    'SELECT record_character_use($1, $2, $3, $4, $5) AS id',
    [data.tokenHash, data.orgId, data.profileId, data.profileVersion, data.context]
  );
  return result.rows[0]!.id;
}

export async function listCharacterUses(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; profileId: string }
): Promise<CharacterUse[]> {
  const data = z.object({ ...authContext, profileId: idSchema }).parse(input);
  const result = await db.query<UseRow>(
    'SELECT id, profile_version, context, used_at FROM list_character_uses($1, $2, $3)',
    [data.tokenHash, data.orgId, data.profileId]
  );
  return result.rows.map((row) => ({
    useId: row.id,
    profileVersion: Number(row.profile_version),
    context: row.context,
    usedAt: toIso(row.used_at),
  }));
}
