import { describe, expect, it } from 'vitest';
import { type Embedder, TenantCache, TenantVectorIndex } from '../src/agents/context-index.ts';

// A fake embedder maps each word to a fixed axis, so similar texts score higher. No provider is called.
const fakeEmbedder: Embedder = {
  embed: async (text) => {
    const words = ['price', 'tone', 'launch'];
    return words.map((w) => (text.toLowerCase().includes(w) ? 1 : 0));
  },
};

describe('tenant-scoped cache and vector index (EP-0506)', () => {
  it('returns a cached value only to the organization that wrote it', () => {
    const cache = new TenantCache<string>();
    cache.set('org-a', 'brief', 'Tenant A brief');
    expect(cache.get('org-a', 'brief')).toBe('Tenant A brief');
    expect(cache.get('org-b', 'brief')).toBeUndefined();
  });

  it('refuses a cache read or write without an organization', () => {
    const cache = new TenantCache<string>();
    expect(() => cache.set('', 'brief', 'x')).toThrow(/organization is required/);
    expect(() => cache.get('', 'brief')).toThrow(/organization is required/);
  });

  it('searches only the organization\u2019s own items, even when another tenant has a closer match', async () => {
    const index = new TenantVectorIndex(fakeEmbedder);
    await index.add('org-b', { id: 'b-secret', text: 'Secret price list for tenant B' });
    await index.add('org-a', { id: 'a-tone', text: 'Tone guide for tenant A' });
    const results = await index.search('org-a', 'price', 5);
    expect(results.map((r) => r.id)).toEqual(['a-tone']);
    expect(results.some((r) => r.id === 'b-secret')).toBe(false);
  });
});
