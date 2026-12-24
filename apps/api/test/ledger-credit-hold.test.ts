import { describe, expect, it } from 'vitest';
import { createCreditLedger } from '../src/billing/credit-ledger.ts';
import { createLedgerCreditHold } from '../src/billing/ledger-credit-hold.ts';
import { createInMemoryUsageRecords, runBillable } from '../src/providers/usage-records.ts';

// EP-0905: a billable operation leaves a ledger trail and a usage record, and the two agree on the cost.

const at = () => '2026-06-01T10:00:00Z';

describe('ledger wired into the job lifecycle (EP-0905)', () => {
  it('reserves, consumes the actual cost, and matches the usage record for the same job', async () => {
    const ledger = createCreditLedger();
    ledger.grant({ orgId: 'org-1', pool: 'purchased', amount: 100, idempotencyKey: 'grant', at: at() });
    const holds = createLedgerCreditHold(ledger, 'org-1', at);
    const usage = createInMemoryUsageRecords();

    const holdId = holds.reserve('job-1', 40);
    await runBillable(
      usage,
      { orgId: 'org-1', taskId: 't', jobId: 'job-1', attempt: 1, provider: 'p', model: 'm', quantity: 4, unit: 'second', priceVersion: 'v1', estimatedMicros: 40_000_000, creditHoldId: holdId },
      async () => ({ value: null, actualMicros: 25_000_000 }),
    );
    holds.finalize(holdId, 25);

    const consumed = ledger.entries('org-1').filter((e) => e.type === 'consume').reduce((sum, e) => sum + e.amount, 0);
    const recordedCost = usage.listForJob('job-1')[0]!.actualMicros! / 1_000_000;
    expect(consumed).toBe(recordedCost);
    expect(ledger.balance('org-1').available.purchased).toBe(75);
  });

  it('releases the whole hold when the job fails, so no credits are lost', async () => {
    const ledger = createCreditLedger();
    ledger.grant({ orgId: 'org-1', pool: 'purchased', amount: 100, idempotencyKey: 'grant', at: at() });
    const holds = createLedgerCreditHold(ledger, 'org-1', at);
    const holdId = holds.reserve('job-2', 40);
    holds.release(holdId);
    expect(ledger.balance('org-1')).toEqual({ available: { subscription: 0, purchased: 100 }, held: { subscription: 0, purchased: 0 } });
  });

  it('does not hold credits twice when the same job is retried', () => {
    const ledger = createCreditLedger();
    ledger.grant({ orgId: 'org-1', pool: 'purchased', amount: 100, idempotencyKey: 'grant', at: at() });
    const holds = createLedgerCreditHold(ledger, 'org-1', at);
    holds.reserve('job-3', 40);
    holds.reserve('job-3', 40);
    expect(ledger.balance('org-1').available.purchased).toBe(60);
  });
});
