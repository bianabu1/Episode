import { describe, expect, it } from 'vitest';
import { checkRoutable, isConfirmed, missingItems, REQUIRED_FOR_ROUTING, type ProviderVerificationRecord } from '../src/providers/verification-record.ts';

const confirmedEvidence = { status: 'confirmed' as const, source: 'https://example.test/pricing', readOn: '2026-12-23' };
const allRequired = Object.fromEntries(REQUIRED_FOR_ROUTING.map((item) => [item, confirmedEvidence]));

describe('provider verification record (EP-0412)', () => {
  it('is not routable while the required items are unconfirmed, and names what is missing', () => {
    const record: ProviderVerificationRecord = { providerId: 'kling', items: {}, dataTermsVerified: false };
    const check = checkRoutable(record);
    expect(check).toMatchObject({ routable: false, reason: 'items_unconfirmed' });
    expect(missingItems(record)).toEqual([...REQUIRED_FOR_ROUTING]);
  });

  it('refuses an item with no source or without a real read date, even when marked confirmed', () => {
    const noSource = { status: 'confirmed' as const, readOn: '2026-12-23' };
    const badDate = { status: 'confirmed' as const, source: 'https://example.test', readOn: 'last week' };
    const record: ProviderVerificationRecord = { providerId: 'x', items: { price_source: noSource, price_unit: badDate }, dataTermsVerified: true };
    expect(isConfirmed(record, 'price_source')).toBe(false);
    expect(isConfirmed(record, 'price_unit')).toBe(false);
  });

  it('is routable only when every required item is confirmed and the data terms are verified', () => {
    expect(checkRoutable({ providerId: 'p', items: allRequired, dataTermsVerified: false })).toEqual({ routable: false, missing: [], reason: 'data_terms_unverified' });
    expect(checkRoutable({ providerId: 'p', items: allRequired, dataTermsVerified: true })).toEqual({ routable: true });
  });
});
