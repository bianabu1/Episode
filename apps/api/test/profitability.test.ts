import { describe, expect, it } from 'vitest';
import { allocateShared, marginAlerts, marginPercent, reconcile } from '../src/billing/profitability.ts';

// EP-0912: shared cost is allocated to the cent; margin alerts fire below the floor; unmatched figures are flagged.

describe('allocation keys and profitability (EP-0912)', () => {
  it('allocates shared cost by the documented key, and the parts sum to the total to the cent', () => {
    const allocated = allocateShared(1000, { a: 1, b: 1, c: 1 }, 'equal');
    expect(Object.values(allocated).reduce((sum, v) => sum + v, 0)).toBe(1000);
    expect(Object.values(allocated).sort()).toEqual([333, 333, 334]);

    expect(allocateShared(1000, { a: 3, b: 1 }, 'usage_share')).toEqual({ a: 750, b: 250 });
  });

  it('computes margin per snapshot and alerts below the floor', () => {
    const snapshots = [
      { customerId: 'acme', plan: 'pro', usageType: 'video', revenueCents: 10_000, costCents: 6_000 },
      { customerId: 'beta', plan: 'starter', usageType: 'video', revenueCents: 10_000, costCents: 9_500 },
      { customerId: 'gamma', plan: 'starter', usageType: 'audio', revenueCents: 0, costCents: 100 },
    ];
    expect(marginPercent(snapshots[0]!)).toBe(40);
    expect(marginAlerts(snapshots, 20)).toEqual([
      'beta video margin 5.0% is below 20%',
      'gamma audio has no revenue to measure margin against',
    ]);
  });

  it('reconciles within the stated tolerance and flags anything outside it', () => {
    expect(reconcile({ ledgerCents: 10_000, invoiceCents: 10_004, toleranceCents: 5 })).toEqual({ matched: true, differenceCents: -4 });
    expect(reconcile({ ledgerCents: 10_000, invoiceCents: 10_500, toleranceCents: 5 })).toEqual({ matched: false, differenceCents: -500 });
  });
});
