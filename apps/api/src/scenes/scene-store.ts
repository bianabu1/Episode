import type { SqlClient } from '@episode/db';
import { z } from 'zod';
import { REFERENCE_ROLES, type ResolutionResult, type SceneReferenceInput } from './reference-resolver.ts';

// Scene store (EP-0321). Input is validated here so no malformed uuid or boolean reaches a SQL cast.
// Authorization, version checks, and asset/profile checks live in the SQL functions in migration 0023.

const idSchema = z.uuid();
const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

export const MAX_SCENE_REFERENCES = 30;

export const referenceItemSchema = z
  .object({
    role: z.enum(REFERENCE_ROLES),
    required: z.boolean().default(false),
    override: z.boolean().default(false),
    slot: z.string().max(120).default(''),
    assetId: idSchema.optional(),
    profileId: idSchema.optional(),
  })
  .strict()
  .refine((item) => (item.assetId === undefined) !== (item.profileId === undefined), {
    message: 'Each reference needs exactly one of assetId or profileId.',
  })
  .refine((item) => (item.role === 'character') === (item.profileId !== undefined), {
    message: 'Character references must name a profile; other roles must name an asset.',
  });

export type ReferenceItemInput = z.input<typeof referenceItemSchema>;

export interface SceneReference {
  position: number;
  role: (typeof REFERENCE_ROLES)[number];
  required: boolean;
  override: boolean;
  slot: string;
  assetId: string | null;
  profileId: string | null;
  profileVersion: number | null;
  available: boolean;
}

export interface SceneReferenceList {
  referencesVersion: number;
  references: SceneReference[];
}

export interface SceneResolution {
  resolutionId: string;
  referencesVersion: number;
  status: string;
  decisions: unknown;
  orderSent: number[];
  providerLimit: number | null;
  createdAt: string;
}

type ReferenceRow = {
  position: number;
  role: SceneReference['role'];
  required: boolean;
  override: boolean;
  slot: string;
  asset_id: string | null;
  profile_id: string | null;
  profile_version: number | null;
  available: boolean;
};

type ResolutionRow = {
  id: string;
  references_version: number;
  status: string;
  decisions: unknown;
  order_sent: number[];
  provider_limit: number | null;
  created_at: Date | string;
};

const toIso = (value: Date | string): string => new Date(value).toISOString();

export async function createScene(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; title: string }
): Promise<string> {
  const data = z.object({ ...authContext, title: z.string().trim().min(1).max(120) }).parse(input);
  const result = await db.query<{ id: string }>('SELECT create_scene($1, $2, $3) AS id', [
    data.tokenHash,
    data.orgId,
    data.title,
  ]);
  return result.rows[0]!.id;
}

export async function getSceneVersion(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; sceneId: string }
): Promise<number> {
  const data = z.object({ ...authContext, sceneId: idSchema }).parse(input);
  const result = await db.query<{ version: number }>('SELECT get_scene_version($1, $2, $3) AS version', [
    data.tokenHash,
    data.orgId,
    data.sceneId,
  ]);
  return Number(result.rows[0]!.version);
}

export async function listSceneReferences(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; sceneId: string }
): Promise<SceneReferenceList> {
  const data = z.object({ ...authContext, sceneId: idSchema }).parse(input);
  const version = await getSceneVersion(db, data);
  const result = await db.query<ReferenceRow>('SELECT * FROM list_scene_references($1, $2, $3)', [
    data.tokenHash,
    data.orgId,
    data.sceneId,
  ]);
  return {
    referencesVersion: version,
    references: result.rows.map((row) => ({
      position: Number(row.position),
      role: row.role,
      required: row.required,
      override: row.override,
      slot: row.slot,
      assetId: row.asset_id,
      profileId: row.profile_id,
      profileVersion: row.profile_version === null ? null : Number(row.profile_version),
      available: row.available,
    })),
  };
}

export function toResolverInput(references: SceneReference[]): SceneReferenceInput[] {
  return references.map((ref) => ({
    position: ref.position,
    role: ref.role,
    required: ref.required,
    override: ref.override,
    slot: ref.profileId ?? ref.slot,
    available: ref.available,
  }));
}

export async function setSceneReferences(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; sceneId: string; expectedVersion: number; items: ReferenceItemInput[] }
): Promise<number> {
  const data = z
    .object({
      ...authContext,
      sceneId: idSchema,
      expectedVersion: z.number().int().min(1),
      items: z.array(referenceItemSchema).max(MAX_SCENE_REFERENCES),
    })
    .parse(input);
  const items = data.items.map((item) => ({
    role: item.role,
    required: item.required,
    override: item.override,
    slot: item.slot,
    assetId: item.assetId,
    profileId: item.profileId,
  }));
  const result = await db.query<{ version: number }>(
    'SELECT set_scene_references($1, $2, $3, $4, $5::jsonb) AS version',
    [data.tokenHash, data.orgId, data.sceneId, data.expectedVersion, JSON.stringify(items)]
  );
  return Number(result.rows[0]!.version);
}

export async function recordSceneResolution(
  db: SqlClient,
  input: {
    tokenHash: string;
    orgId: string;
    sceneId: string;
    referencesVersion: number;
    resolution: ResolutionResult;
    providerLimit: number | null;
  }
): Promise<string> {
  const data = z
    .object({
      ...authContext,
      sceneId: idSchema,
      referencesVersion: z.number().int().min(1),
      providerLimit: z.number().int().min(1).max(MAX_SCENE_REFERENCES).nullable(),
    })
    .parse(input);
  const result = await db.query<{ id: string }>(
    'SELECT record_reference_resolution($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8) AS id',
    [
      data.tokenHash,
      data.orgId,
      data.sceneId,
      data.referencesVersion,
      input.resolution.status,
      JSON.stringify(input.resolution.decisions),
      JSON.stringify(input.resolution.order),
      data.providerLimit,
    ]
  );
  return result.rows[0]!.id;
}

export async function listSceneResolutions(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; sceneId: string }
): Promise<SceneResolution[]> {
  const data = z.object({ ...authContext, sceneId: idSchema }).parse(input);
  const result = await db.query<ResolutionRow>(
    'SELECT * FROM list_reference_resolutions($1, $2, $3)',
    [data.tokenHash, data.orgId, data.sceneId]
  );
  return result.rows.map((row) => ({
    resolutionId: row.id,
    referencesVersion: Number(row.references_version),
    status: row.status,
    decisions: row.decisions,
    orderSent: row.order_sent,
    providerLimit: row.provider_limit === null ? null : Number(row.provider_limit),
    createdAt: toIso(row.created_at),
  }));
}
