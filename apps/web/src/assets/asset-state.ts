import { ApiError } from '../lib/api-client';
import type { AssetMetadataValue, AssetTypeField } from './asset-types';

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function fileProblem(file: { size: number }): string | null {
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_UPLOAD_BYTES) return 'This file is larger than 25 MB.';
  return null;
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Chunked so large files do not exceed the argument limit of String.fromCharCode.
export function toBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export type MetadataResult = { metadata: Record<string, AssetMetadataValue> } | { error: string };

// Builds the metadata object for the asset type's fields. Values arrive as form strings.
export function buildMetadata(
  fields: readonly AssetTypeField[],
  values: Record<string, string>,
): MetadataResult {
  const metadata: Record<string, AssetMetadataValue> = {};
  for (const field of fields) {
    const raw = (values[field.key] ?? '').trim();
    if (raw === '') {
      if (field.required) return { error: `${field.label} is required.` };
      continue;
    }
    if (field.type === 'number') {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) return { error: `${field.label} must be a number.` };
      metadata[field.key] = parsed;
    } else if (field.type === 'boolean') {
      metadata[field.key] = raw === 'true';
    } else {
      if (field.maxLength && raw.length > field.maxLength) {
        return { error: `${field.label} must be ${field.maxLength} characters or fewer.` };
      }
      metadata[field.key] = raw;
    }
  }
  return { metadata };
}

export function assetErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.status === 413) return 'This file is too large to upload. The limit is 25 MB.';
  switch (error.code) {
    case 'unsupported_file_type':
      return 'This file type is not supported. Try a common image, video, or document format.';
    case 'malware_detected':
      return 'This file was rejected by the malware scan and was not stored.';
    case 'validation_failed':
      return 'This file is empty or the details are invalid. Check the file and form, then try again.';
    case 'version_conflict':
      return 'This asset was changed by someone else. Reload and try again.';
    case 'forbidden':
      return 'You do not have permission to do that.';
    case 'not_found':
      return 'This asset could not be found.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
