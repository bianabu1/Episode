import { describe, expect, it } from 'vitest';
import { reconcileCosts } from '../src/billing/cost-reconciliation.ts';
import { buildPlatformFinanceInputs } from '../src/billing/platform-finance.ts';

describe('platform finance inputs (EP-0907)', () => {
  it('counts unmatched records and export lines from the reconciliation, and keeps the finalized total', () => {
    const reconciliation = reconcileCosts({
      records: [
        { jobId: 'j1', provider: 'p', amountCents: 100, priceVersion: 'v1', kind: 'finalized' },
        { jobId: 'j2', provider: 'p', amountCents: 50, priceVersion: 'v1', kind: 'finalized' },
        { jobId: 'j3', provider: 'p', amountCents: 20, priceVersion: 'v1', kind: 'estimate' },
      ],
      exportLines: [{ jobId: 'j1', provider: 'p', amountCents: 100 }, { jobId: 'j9', provider: 'p', amountCents: 5 }],
      toleranceCents: 0,
      reviewed: false,
    });
    const inputs = buildPlatformFinanceInputs({ reconciliation, reviewed: false, margins: [], marginFloorPercent: 20, failureCosts: [] });
    expect(inputs.finalizedTotalCents).toBe(150);
    expect(inputs.unmatchedRecords).toBe(2); // j2 has no provider line; j9 has no record
  });

  it('carries margin alerts below the floor, and reports no data before a reconciliation exists', () => {
    const inputs = buildPlatformFinanceInputs({
      reconciliation: null,
      reviewed: false,
      margins: [{ customerId: 'c1', plan: 'pro', usageType: 'video', revenueCents: 100, costCents: 95 }],
      marginFloorPercent: 20,
      failureCosts: [],
    });
    expect(inputs.finalizedTotalCents).toBeNull();
    expect(inputs.unmatchedRecords).toBeNull();
    expect(inputs.marginAlerts).toEqual(['c1 video margin 5.0% is below 20%']);
  });
});
