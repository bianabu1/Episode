import { describe, expect, it } from 'vitest';
import { type CostRecord, reconcileCosts } from '../src/billing/cost-reconciliation.ts';
import { type LedgerEntry } from '../src/billing/credit-ledger.ts';
import { customerBalance, customerHistory } from '../src/billing/customer-credits.ts';
import { checkEnvironment, resolveEnvironmentName, type EnvironmentSpec } from '../src/config/environments.ts';

// EP-0906: unmatched records are listed, estimates stay apart, month-end waits for a review.
// EP-0908: the customer sees credits and never provider costs, margins or routing.
// EP-1201: an environment is ready only with every key, no secret literal, and an explicitly named environment.

describe('cost tracking and reconciliation (EP-0906)', () => {
  const records: CostRecord[] = [
    { jobId: 'j1', provider: 'a', amountCents: 500, priceVersion: 'v1', kind: 'finalized' },
    { jobId: 'j2', provider: 'a', amountCents: 300, priceVersion: 'v1', kind: 'finalized' },
    { jobId: 'j3', provider: 'a', amountCents: 900, priceVersion: 'v1', kind: 'estimate' },
  ];

  it('lists unmatched records on both sides and keeps estimates out of the finalized total', () => {
    const report = reconcileCosts({
      records,
      exportLines: [
        { jobId: 'j1', provider: 'a', amountCents: 500 },
        { jobId: 'j9', provider: 'a', amountCents: 40 },
      ],
      toleranceCents: 0,
      reviewed: false,
    });
    expect(report.unmatchedRecords).toEqual(['j2']);
    expect(report.unmatchedExportLines).toEqual(['j9']);
    expect(report.estimatesExcluded).toBe(1);
    expect(report.finalizedTotalCents).toBe(800);
    expect(report.humanReviewRequired).toBe(true);
  });

  it('cannot publish month-end figures until a human has reviewed the exceptions', () => {
    const exports = [
      { jobId: 'j1', provider: 'a', amountCents: 500 },
      { jobId: 'j2', provider: 'a', amountCents: 300 },
    ];
    expect(reconcileCosts({ records, exportLines: exports, toleranceCents: 0, reviewed: false }).monthEndPublishable).toBe(true);
    const withException = reconcileCosts({ records, exportLines: [...exports.slice(0, 1)], toleranceCents: 0, reviewed: false });
    expect(withException.monthEndPublishable).toBe(false);
    expect(reconcileCosts({ records, exportLines: [...exports.slice(0, 1)], toleranceCents: 0, reviewed: true }).monthEndPublishable).toBe(true);
  });
});

describe('customer billing view (EP-0908)', () => {
  const entries: LedgerEntry[] = [
    { id: 'e1', orgId: 'o', type: 'grant', pool: 'purchased', amount: 100, reservationId: null, operation: null, idempotencyKey: 'g', at: '2026-06-01T10:00:00Z' },
    { id: 'e2', orgId: 'o', type: 'reserve', pool: 'purchased', amount: 40, reservationId: 'r1', operation: 'video-1', idempotencyKey: 'r', at: '2026-06-02T09:00:00Z' },
    { id: 'e3', orgId: 'o', type: 'consume', pool: 'purchased', amount: 25, reservationId: 'r1', operation: 'video-1', idempotencyKey: 'c', at: '2026-06-02T09:30:00Z' },
    { id: 'e4', orgId: 'o', type: 'release', pool: 'purchased', amount: 15, reservationId: 'r1', operation: 'video-1', idempotencyKey: 'rel', at: '2026-06-02T09:30:00Z' },
  ];

  it('shows credits and their reasons, and never internal costs, routing or margins', () => {
    const history = customerHistory(entries);
    expect(history.map((h) => h.description)).toEqual([
      'Credits added',
      'Credits reserved for a generation',
      'Credits used',
      'Unused reserved credits returned',
    ]);
    const text = JSON.stringify({ balance: customerBalance({ available: { subscription: 0, purchased: 90 }, held: { subscription: 0, purchased: 0 } }), history });
    for (const hidden of ['provider', 'priceVersion', 'costUsdCents', 'margin', 'routing', 'idempotency', 'reservationId']) {
      expect(text).not.toContain(hidden);
    }
  });
});

describe('environment configuration (EP-1201)', () => {
  const spec: EnvironmentSpec = {
    name: 'staging',
    requiredKeys: ['DATABASE_URL', 'EPISODE_ENV'],
    fixed: { EPISODE_ENV: 'staging' },
  };

  it('requires an explicit environment name and refuses an unknown one', () => {
    expect(() => resolveEnvironmentName(undefined)).toThrow(/no default environment/);
    expect(() => resolveEnvironmentName('qa')).toThrow(/unknown environment/);
    expect(resolveEnvironmentName('production')).toBe('production');
  });

  it('is ready only with every key present, from the runtime or the fixed values', () => {
    expect(checkEnvironment(spec, { DATABASE_URL: 'postgres://db' })).toEqual({ ready: true, missing: [], secretLiterals: [] });
    expect(checkEnvironment(spec, {})).toEqual({ ready: false, missing: ['DATABASE_URL'], secretLiterals: [] });
  });

  it('fails a configuration file that holds a secret literal', () => {
    const leaky: EnvironmentSpec = { ...spec, fixed: { ...spec.fixed, PROVIDER_KEY: 'sk_live_abcdef1234567890' } };
    expect(checkEnvironment(leaky, { DATABASE_URL: 'postgres://db' })).toEqual({ ready: false, missing: [], secretLiterals: ['PROVIDER_KEY'] });
  });
});
