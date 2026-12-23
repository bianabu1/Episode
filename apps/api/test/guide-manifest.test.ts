import { describe, expect, it } from 'vitest';
import { buildManifest, isListed } from '../src/guide/manifest.ts';
import type { RegistryEntry } from '../src/guide/guide-policy.ts';

// EP-0511: the published manifest lists only targets the bot may point at, and is stable under reordering.

const registry = new Map<string, RegistryEntry>([
  ['campaigns.new', { id: 'campaigns.new', requiredPermission: 'campaign:write', audience: 'customer' }],
  ['asset.approve', { id: 'asset.approve', requiredPermission: 'asset:review', action: 'approve', audience: 'customer' }],
  ['staff.runbook', { id: 'staff.runbook', requiredPermission: 'platform:read', audience: 'staff' }],
]);

describe('guide permission manifest (EP-0511)', () => {
  it('lists only the customer screens and never a never-by-bot target', () => {
    const manifest = buildManifest(registry, 'customer');
    expect(manifest.entries.map((e) => e.id)).toEqual(['campaigns.new']);
    expect(isListed(manifest, 'asset.approve')).toBe(false);
    expect(isListed(manifest, 'staff.runbook')).toBe(false);
  });

  it('is stable under the order entries were registered, and changes when an entry changes', () => {
    const reordered = new Map([...registry].reverse());
    expect(buildManifest(reordered, 'customer').sha256).toBe(buildManifest(registry, 'customer').sha256);

    const changed = new Map(registry);
    changed.set('campaigns.new', { id: 'campaigns.new', requiredPermission: 'campaign:read', audience: 'customer' });
    expect(buildManifest(changed, 'customer').sha256).not.toBe(buildManifest(registry, 'customer').sha256);
  });
});
