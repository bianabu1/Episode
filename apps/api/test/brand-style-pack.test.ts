import { describe, expect, it } from 'vitest';
import { parseBrandProfile, separateFacts } from '../src/brand/brand-brain.ts';
import {
  assetStylePinStatus,
  pinAssetToStylePack,
  stylePackContentHash,
} from '../src/brand/brand-style-pack.ts';

const CAPTURED_AT = '2025-01-01T00:00:00.000Z';
const inferred = <T>(value: T) => ({
  status: 'inferred' as const,
  value,
  provenance: { source: 'ai_extraction' as const, capturedAt: CAPTURED_AT, model: 'extractor-1', confidence: 0.7 },
});
const palette = (hex: string) => [{ role: 'primary' as const, name: 'Navy', hex }];

describe('brand style pack facets', () => {
  it('parses style facets as inferred and keeps them out of the verified group', () => {
    const profile = parseBrandProfile({
      palette: inferred(palette('#1A2B3C')),
      typography: inferred({ heading: 'Serif', body: 'Sans', hebrewFallback: 'Arial' }),
      logoRules: inferred({ clearSpaceRatio: 0.25, minWidthPx: 120, misuse: ['Do not stretch'] }),
    });
    const { verified, inferred: inferredFacts } = separateFacts(profile);
    expect(verified).toEqual({});
    expect(Object.keys(inferredFacts).sort()).toEqual(['logoRules', 'palette', 'typography']);
  });

  it('rejects an invalid hex colour and an unknown facet key', () => {
    expect(() => parseBrandProfile({ palette: inferred(palette('navy')) })).toThrow();
    expect(() => parseBrandProfile({ fonts: inferred('Serif') })).toThrow();
  });

  it('changes the content hash when a style facet changes but not when messaging changes', () => {
    const base = parseBrandProfile({ palette: inferred(palette('#1A2B3C')), approvedMessaging: inferred(['Fast']) });
    const messagingOnly = parseBrandProfile({ palette: inferred(palette('#1A2B3C')), approvedMessaging: inferred(['Simple']) });
    const styleChanged = parseBrandProfile({ palette: inferred(palette('#FFFFFF')), approvedMessaging: inferred(['Fast']) });

    expect(stylePackContentHash(messagingOnly)).toBe(stylePackContentHash(base));
    expect(stylePackContentHash(styleChanged)).not.toBe(stylePackContentHash(base));
  });

  it('keeps the hash stable regardless of key order in the stored body', () => {
    const a = parseBrandProfile({ artDirection: inferred('Bold'), audioIdentity: inferred('Warm') });
    const b = parseBrandProfile({ audioIdentity: inferred('Warm'), artDirection: inferred('Bold') });
    expect(stylePackContentHash(a)).toBe(stylePackContentHash(b));
  });

  it('ignores verifier stamps but not a verified/inferred change', () => {
    const verifiedBy = (id: string) => ({
      status: 'verified' as const,
      value: [{ role: 'primary' as const, name: 'Navy', hex: '#1A2B3C' }],
      provenance: { source: 'user' as const, capturedAt: CAPTURED_AT },
      verifiedBy: id,
      verifiedAt: '2025-01-02T00:00:00.000Z',
    });
    const a = parseBrandProfile({ palette: verifiedBy('11111111-1111-4111-8111-111111111111') });
    const b = parseBrandProfile({ palette: verifiedBy('22222222-2222-4222-8222-222222222222') });
    const asInferred = parseBrandProfile({ palette: inferred(palette('#1A2B3C')) });

    expect(stylePackContentHash(b)).toBe(stylePackContentHash(a));
    expect(stylePackContentHash(asInferred)).not.toBe(stylePackContentHash(a));
  });

  it('keeps an approved asset pinned and reports it superseded after a pack update', () => {
    const v1 = { brandVersion: 1, contentHash: stylePackContentHash(parseBrandProfile({ artDirection: inferred('Bold') })) };
    const v2 = { brandVersion: 2, contentHash: stylePackContentHash(parseBrandProfile({ artDirection: inferred('Quiet') })) };
    const pin = pinAssetToStylePack(v1);

    expect(assetStylePinStatus(pin, v1)).toBe('current');
    expect(assetStylePinStatus(pin, v2)).toBe('superseded');
    expect(pin).toEqual(v1);
    expect(Object.isFrozen(pin)).toBe(true);
  });
});
