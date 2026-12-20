import type { SqlClient } from '@episode/db';
import { z } from 'zod';

// Asset type registry (EP-0317). Types are rows in asset_types; each row's fields drive
// server-side metadata validation and the UI form, so a new type needs only a row.

export const ASSET_TYPE_KEY_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;
const MAX_METADATA_BYTES = 4096;
const DEFAULT_TEXT_MAX_LENGTH = 500;

const fieldSchema = z
  .object({
    key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,39}$/),
    label: z.string().min(1).max(80),
    type: z.enum(['text', 'number', 'boolean', 'select']),
    required: z.boolean(),
    maxLength: z.number().int().positive().max(4096).optional(),
    options: z.array(z.string().min(1).max(60)).min(1).max(50).optional(),
  })
  .strict();

export type AssetTypeField = z.infer<typeof fieldSchema>;

export interface AssetType {
  key: string;
  label: string;
  category: string;
  fields: AssetTypeField[];
}

export type AssetMetadata = Record<string, string | number | boolean>;

type AssetTypeRow = { key: string; label: string; category: string; fields: unknown };

const toAssetType = (row: AssetTypeRow): AssetType => ({
  key: row.key,
  label: row.label,
  category: row.category,
  fields: z.array(fieldSchema).parse(row.fields),
});

export async function listAssetTypes(db: SqlClient): Promise<AssetType[]> {
  const result = await db.query<AssetTypeRow>(
    'SELECT key, label, category, fields FROM asset_types ORDER BY category, key'
  );
  return result.rows.map(toAssetType);
}

export async function findAssetType(db: SqlClient, key: string): Promise<AssetType | null> {
  if (!ASSET_TYPE_KEY_PATTERN.test(key)) return null;
  const result = await db.query<AssetTypeRow>(
    'SELECT key, label, category, fields FROM asset_types WHERE key = $1',
    [key]
  );
  const row = result.rows[0];
  return row ? toAssetType(row) : null;
}

export type MetadataResult = { ok: true; metadata: AssetMetadata } | { ok: false; message: string };

const fail = (message: string): MetadataResult => ({ ok: false, message });

function checkField(field: AssetTypeField, value: unknown): string | null {
  switch (field.type) {
    case 'text': {
      if (typeof value !== 'string') return `${field.label} must be text.`;
      const max = field.maxLength ?? DEFAULT_TEXT_MAX_LENGTH;
      return value.length > max ? `${field.label} must be ${max} characters or fewer.` : null;
    }
    case 'number':
      // Limited to a range where JavaScript and jsonb print the same digits, so the size check stays exact.
      return typeof value === 'number' &&
        (value === 0 || (Math.abs(value) >= 1e-6 && Math.abs(value) <= 1e15))
        ? null
        : `${field.label} must be a number between 0.000001 and 1000000000000000.`;
    case 'boolean':
      return typeof value === 'boolean' ? null : `${field.label} must be true or false.`;
    case 'select':
      return typeof value === 'string' && field.options?.includes(value)
        ? null
        : `${field.label} must be one of the listed options.`;
  }
}

// Unknown keys are rejected rather than stored, so metadata can only hold what the registry defines.
export function validateAssetMetadata(type: AssetType, input: unknown): MetadataResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return fail('Metadata must be an object.');
  }
  const record = input as Record<string, unknown>;
  const known = new Set(type.fields.map((field) => field.key));
  const unknownKey = Object.keys(record).find((key) => !known.has(key));
  if (unknownKey) return fail(`Unknown metadata field: ${unknownKey}.`);

  const metadata: AssetMetadata = {};
  for (const field of type.fields) {
    const value = record[field.key];
    if (value === undefined || value === null || value === '') {
      if (field.required) return fail(`${field.label} is required.`);
      continue;
    }
    const error = checkField(field, value);
    if (error) return fail(error);
    metadata[field.key] = value as string | number | boolean;
  }

  // The database caps jsonb text, which adds a space after each colon and comma. Two bytes per key
  // covers that spacing.
  const size = Buffer.byteLength(JSON.stringify(metadata), 'utf8') + 2 * Object.keys(metadata).length;
  if (size > MAX_METADATA_BYTES) return fail('Metadata is too large.');
  return { ok: true, metadata };
}
