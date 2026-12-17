import { createHash } from 'node:crypto';
import type { SqlClient } from '@episode/db';
import type { BrandProfile } from './brand-brain.ts';
import { loadLatestBrandProfile, type BrandProfileRecord } from './brand-store.ts';

// Brand Style Pack (EP-0304a). The pack is the style facets of the Brand Brain
// profile. Agents receive a reference (version and content hash), never a copy.
// Approved assets pin the reference they were approved against, so a later pack
// update marks them superseded but never changes them.

export const STYLE_PACK_KEYS = [
  'palette',
  'typography',
  'logoRules',
  'artDirection',
  'motionPrinciples',
  'audioIdentity',
] as const;

export interface StylePackReference {
  brandVersion: number;
  contentHash: string;
}

export type AssetStylePin = StylePackReference;

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Hash over the style facets' agent-visible content (status, value, provenance).
 * Verifier stamps are excluded so the database stamping does not change pack identity,
 * while a verified/inferred change still does. Messaging edits do not change it.
 */
export function stylePackContentHash(profile: BrandProfile): string {
  const facets: Record<string, unknown> = {};
  for (const key of STYLE_PACK_KEYS) {
    const facet = profile[key];
    if (facet !== undefined) {
      facets[key] = { status: facet.status, value: facet.value, provenance: facet.provenance };
    }
  }
  return createHash('sha256').update(canonicalJson(facets)).digest('hex');
}

export function stylePackReference(record: BrandProfileRecord): StylePackReference {
  return { brandVersion: record.version, contentHash: stylePackContentHash(record.body) };
}

/** Returns the latest style pack reference for agents, or null when no profile exists. */
export async function loadStylePackReference(
  db: SqlClient,
  input: { tokenHash: string; orgId: string },
): Promise<StylePackReference | null> {
  const record = await loadLatestBrandProfile(db, input);
  return record ? stylePackReference(record) : null;
}

/** Pins an approved asset to the pack reference it was approved against. */
export function pinAssetToStylePack(reference: StylePackReference): AssetStylePin {
  return Object.freeze({ ...reference });
}

/**
 * Reports whether an asset's pin still matches the current pack. A superseded pin
 * is advisory only: the asset itself is not modified.
 */
export function assetStylePinStatus(
  pin: AssetStylePin,
  latest: StylePackReference,
): 'current' | 'superseded' {
  return pin.contentHash === latest.contentHash ? 'current' : 'superseded';
}
