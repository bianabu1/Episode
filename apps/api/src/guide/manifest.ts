import { createHash } from 'node:crypto';
import { NEVER_BY_BOT, type RegistryEntry } from './guide-policy.ts';

// Published permission manifest for the Guide (EP-0511). It lists, per audience, the screens the bot may point at
// and the permission each needs. Never-by-bot targets never appear in a manifest. The manifest is hashed, so a
// published version can be pinned and any change is visible as a new hash.

export interface ManifestEntry {
  id: string;
  requiredPermission: string;
}

export interface PermissionManifest {
  audience: 'customer' | 'staff';
  entries: ManifestEntry[];
  sha256: string;
}

export function buildManifest(registry: ReadonlyMap<string, RegistryEntry>, audience: 'customer' | 'staff'): PermissionManifest {
  const entries = [...registry.values()]
    .filter((entry) => entry.audience === audience)
    .filter((entry) => !(entry.action && (NEVER_BY_BOT as readonly string[]).includes(entry.action)))
    .map((entry) => ({ id: entry.id, requiredPermission: entry.requiredPermission }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const sha256 = createHash('sha256').update(JSON.stringify({ audience, entries })).digest('hex');
  return { audience, entries, sha256 };
}

// A bridge target is usable only if the manifest for the user's audience lists it.
export function isListed(manifest: PermissionManifest, targetId: string): boolean {
  return manifest.entries.some((entry) => entry.id === targetId);
}
