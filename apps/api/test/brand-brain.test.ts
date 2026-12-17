import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  nextBrandProfileVersion,
  parseBrandProfile,
  separateFacts,
  verifyFact,
  type BrandProfile,
  type BrandProfileVersion,
} from '../src/brand/brand-brain.ts';

const CAPTURED_AT = '2025-01-01T10:00:00.000Z';
const NOW = new Date('2025-01-02T09:00:00.000Z');
const USER = randomUUID();

const verifiedFact = <T>(value: T) => ({
  status: 'verified' as const,
  value,
  provenance: { source: 'user' as const, capturedAt: CAPTURED_AT },
  verifiedBy: USER,
  verifiedAt: CAPTURED_AT,
});

const inferredFact = <T>(value: T, confidence = 0.6) => ({
  status: 'inferred' as const,
  value,
  provenance: {
    source: 'website' as const,
    sourceRef: 'https://example.test/about',
    capturedAt: CAPTURED_AT,
    model: 'extractor-v1',
    confidence,
  },
});

describe('brand profile validation', () => {
  it('accepts facts that are either verified or inferred with provenance', () => {
    const profile = parseBrandProfile({
      positioning: verifiedFact('Calm finance tools for freelancers'),
      audience: inferredFact('Freelance designers aged 25-40'),
    });
    expect(profile.audience?.status).toBe('inferred');
  });

  it('rejects an inferred fact without a model or confidence', () => {
    expect(() =>
      parseBrandProfile({
        voice: { status: 'inferred', value: 'Warm', provenance: { source: 'website', capturedAt: CAPTURED_AT } },
      }),
    ).toThrow();
  });

  it('rejects a verified fact that does not name the verifying user', () => {
    expect(() =>
      parseBrandProfile({
        voice: { status: 'verified', value: 'Warm', provenance: { source: 'user', capturedAt: CAPTURED_AT } },
      }),
    ).toThrow();
  });

  it('rejects unknown fields so unreviewed data cannot slip into the profile', () => {
    expect(() => parseBrandProfile({ logoUrl: 'https://example.test/logo.png' })).toThrow();
  });

  it('rejects confidence outside the 0 to 1 range', () => {
    expect(() =>
      parseBrandProfile({ audience: inferredFact('Students', 1.5) }),
    ).toThrow();
  });
});

describe('verified and inferred separation', () => {
  it('splits facts into verified and inferred groups without merging them', () => {
    const profile = parseBrandProfile({
      positioning: verifiedFact('Calm finance tools'),
      audience: inferredFact('Freelancers'),
      products: verifiedFact(['Budget app']),
    });
    const { verified, inferred } = separateFacts(profile);
    expect(Object.keys(verified).sort()).toEqual(['positioning', 'products']);
    expect(Object.keys(inferred)).toEqual(['audience']);
    expect(verified.positioning).toBe('Calm finance tools');
  });
});

describe('verifying an inferred fact', () => {
  it('turns an inferred value into a verified one and keeps its provenance', () => {
    const fact = inferredFact('Freelancers');
    const verified = verifyFact(fact, USER, NOW);
    expect(verified).toMatchObject({
      status: 'verified',
      value: 'Freelancers',
      verifiedBy: USER,
      verifiedAt: NOW.toISOString(),
      provenance: fact.provenance,
    });
  });

  it('leaves an already verified fact unchanged', () => {
    const fact = verifiedFact('Calm tools');
    expect(verifyFact(fact, randomUUID(), NOW)).toBe(fact);
  });
});

describe('profile versioning', () => {
  const body: BrandProfile = parseBrandProfile({ positioning: verifiedFact('Calm tools') });

  it('starts at version 1 with no history', () => {
    const first = nextBrandProfileVersion([], body, USER, NOW);
    expect(first).toMatchObject({ version: 1, editedBy: USER, editedAt: NOW.toISOString() });
  });

  it('creates version 2 after version 1 and never rewrites the earlier body', () => {
    const first = nextBrandProfileVersion([], body, USER, NOW);
    const changed = parseBrandProfile({ positioning: verifiedFact('Bold tools') });
    const second = nextBrandProfileVersion([first], changed, USER, NOW);
    expect(second.version).toBe(2);
    expect(first.body).toEqual(body);
    expect(second.body).toEqual(changed);
  });

  it('numbers versions from the highest existing version, not the list length', () => {
    const history: BrandProfileVersion[] = [
      { version: 3, body, editedBy: USER, editedAt: NOW.toISOString() },
    ];
    expect(nextBrandProfileVersion(history, body, USER, NOW).version).toBe(4);
  });
});
