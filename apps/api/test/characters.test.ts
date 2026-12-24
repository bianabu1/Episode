import { describe, expect, it } from 'vitest';
import { type CharacterBible, type ConsentRecord, assertBibleUsable, checkConsent, reviewContinuity } from '../src/creative/characters.ts';

// EP-0612: no likeness or cloned voice without a valid consent; continuity drift always reaches a human.

const now = new Date('2026-06-01T00:00:00Z');
const consent = (overrides: Partial<ConsentRecord> = {}): ConsentRecord => ({
  id: 'c1',
  subjectId: 'person-1',
  kind: 'likeness',
  scope: 'episode:s1',
  grantedAt: new Date('2026-01-01T00:00:00Z'),
  expiresAt: new Date('2027-01-01T00:00:00Z'),
  revokedAt: null,
  ...overrides,
});
const request = { subjectId: 'person-1', kind: 'likeness' as const, scope: 'episode:s1' };

describe('characters, continuity and consent (EP-0612)', () => {
  it('blocks likeness generation with no consent record for that subject and scope', () => {
    expect(checkConsent(request, [], now)).toEqual({ allowed: false, reason: 'no likeness consent for this scope' });
    expect(checkConsent(request, [consent({ subjectId: 'person-2' })], now).allowed).toBe(false);
  });

  it('allows generation only for the scope the subject agreed to', () => {
    expect(checkConsent({ ...request, scope: 'ad:spring' }, [consent()], now).allowed).toBe(false);
    expect(checkConsent(request, [consent()], now)).toEqual({ allowed: true, consentId: 'c1' });
  });

  it('blocks a cloned voice when only likeness consent exists', () => {
    expect(checkConsent({ ...request, kind: 'voice' }, [consent()], now).allowed).toBe(false);
  });

  it('treats a revoked or expired consent as no consent', () => {
    expect(checkConsent(request, [consent({ revokedAt: new Date('2026-03-01T00:00:00Z') })], now)).toEqual({
      allowed: false,
      reason: 'likeness consent is revoked or expired',
    });
    expect(checkConsent(request, [consent({ expiresAt: new Date('2026-05-01T00:00:00Z') })], now).allowed).toBe(false);
  });

  it('requires an approved bible with a name and at least one reference image', () => {
    const bible: CharacterBible = {
      seriesId: 's1',
      version: 1,
      name: 'Maya',
      role: 'host',
      appearance: 'short dark hair',
      referenceImageIds: ['img-1'],
      voice: null,
      wardrobe: 'navy jacket',
      forbiddenChanges: ['hair color'],
      approved: false,
    };
    expect(() => assertBibleUsable(bible)).toThrow(/not approved/);
    expect(() => assertBibleUsable({ ...bible, approved: true, referenceImageIds: [] })).toThrow(/no reference images/);
    expect(() => assertBibleUsable({ ...bible, approved: true })).not.toThrow();
  });

  it('sends every shot to human review, flagging drift and missing signals', () => {
    const reviews = reviewContinuity(
      [
        { shotId: 'a', similarity: 0.92 },
        { shotId: 'b', similarity: 0.5 },
        { shotId: 'c', similarity: null },
      ],
      0.8,
    );
    expect(reviews.map((r) => [r.shotId, r.drift, r.requiresHumanReview])).toEqual([
      ['a', false, true],
      ['b', true, true],
      ['c', true, true],
    ]);
  });
});
