import type { SqlClient } from '@episode/db';
import { parseBrandProfile, type BrandProfile } from './brand-brain.ts';

export interface BrandProfileRecord {
  version: number;
  body: BrandProfile;
  editedBy: string;
  editedAt: string;
}

/**
 * Saves a new brand profile version. The body is validated before it reaches the
 * database, and the database function decides whether the caller may edit.
 */
export async function saveBrandProfile(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; body: unknown; changeNote?: string },
): Promise<number> {
  const body = parseBrandProfile(input.body);
  const result = await db.query<{ brand_profile_save: number }>(
    'SELECT brand_profile_save($1, $2, $3::jsonb, $4) AS brand_profile_save',
    [input.tokenHash, input.orgId, JSON.stringify(body), input.changeNote ?? null],
  );
  return result.rows[0]!.brand_profile_save;
}

/** Returns the latest brand profile, or null when none has been saved yet. */
export async function loadLatestBrandProfile(
  db: SqlClient,
  input: { tokenHash: string; orgId: string },
): Promise<BrandProfileRecord | null> {
  const result = await db.query<{ version: number; body: unknown; edited_by: string; edited_at: Date | string }>(
    'SELECT version, body, edited_by, edited_at FROM brand_profile_latest($1, $2)',
    [input.tokenHash, input.orgId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    version: row.version,
    body: parseBrandProfile(row.body),
    editedBy: row.edited_by,
    editedAt: new Date(row.edited_at).toISOString(),
  };
}
