import { describe, expect, it } from 'vitest';
import { customerDataAllowed, type ProviderFacts, watchProvider } from '../src/providers/change-watch.ts';
import { dueState, scheduleReport } from '../src/governance/assurance-schedule.ts';
import { evaluateBudgets } from '../src/performance/budgets.ts';

// EP-1210: a changed provider is reported; changed data terms block customer data until re-verified.
// EP-1214: a review is shown as overdue when it is late, never as done.
// EP-1304: an unmeasured budget fails, and a value outside its limit fails.

const approved: ProviderFacts = {
  providerId: 'provider-a',
  models: ['model-1', 'model-2'],
  pricePerUnitCents: { 'model-1': 10, 'model-2': 20 },
  dataTermsVersion: '2026-01',
  limitsPerMinute: 60,
};

describe('provider and platform change watch (EP-1210)', () => {
  it('reports a new model, a removed model, a price change and a limit change', () => {
    const current: ProviderFacts = { ...approved, models: ['model-1', 'model-3'], pricePerUnitCents: { 'model-1': 12, 'model-2': 20 }, limitsPerMinute: 30 };
    const findings = watchProvider(approved, current).map((f) => f.kind);
    expect(findings).toEqual(['model_added', 'model_removed', 'price_changed', 'limit_changed']);
  });

  it('blocks customer data when the data terms change, until re-verification', () => {
    const changedTerms = watchProvider(approved, { ...approved, dataTermsVersion: '2026-06' });
    expect(changedTerms).toEqual([
      expect.objectContaining({ kind: 'data_terms_changed', blocksCustomerData: true }),
    ]);
    expect(customerDataAllowed(changedTerms)).toBe(false);
    expect(customerDataAllowed(watchProvider(approved, approved))).toBe(true);
  });
});

describe('human assurance schedule (EP-1214)', () => {
  it('marks a review due at its interval, and overdue once it is more than a week late', () => {
    const access = { id: 'access-review', everyDays: 90, lastDoneOn: '2026-01-01' };
    expect(dueState(access, '2026-03-01')).toEqual({ state: 'ok', dueOn: '2026-04-01' });
    expect(dueState(access, '2026-04-01').state).toBe('due');
    expect(dueState(access, '2026-04-20').state).toBe('overdue');
  });

  it('shows a review that has never been done as not yet done, not as done', () => {
    expect(scheduleReport([{ id: 'red-team', everyDays: 180, lastDoneOn: null }], '2026-06-01')).toEqual([
      { id: 'red-team', state: 'not_yet_done', dueOn: null },
    ]);
  });
});

describe('performance budgets (EP-1304)', () => {
  const budgets = [
    { name: 'p95_render_ms', limit: 300, unit: 'ms' as const, direction: 'max' as const },
    { name: 'throughput_rps', limit: 50, unit: 'requests_per_second' as const, direction: 'min' as const },
  ];

  it('passes values within their limits and fails values outside them', () => {
    const results = evaluateBudgets(budgets, { p95_render_ms: 280, throughput_rps: 40 });
    expect(results.map((r) => [r.name, r.passed])).toEqual([
      ['p95_render_ms', true],
      ['throughput_rps', false],
    ]);
    expect(results[1]!.reason).toBe('40 requests_per_second is outside the minimum of 50');
  });

  it('fails a budget that was not measured', () => {
    expect(evaluateBudgets(budgets, { p95_render_ms: 280 })[1]).toMatchObject({ passed: false, measured: null, reason: 'not measured' });
  });
});
