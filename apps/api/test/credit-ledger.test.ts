import { describe, expect, it } from 'vitest';
import { InsufficientCredits, createCreditLedger } from '../src/billing/credit-ledger.ts';

// EP-0904: no negative balance under concurrent spending, a duplicate request deducts once, a failed generation releases
// its reservation, and subscription credits are spent before purchased ones.

const at = '2026-06-01T10:00:00Z';

describe('credit ledger (EP-0904)', () => {
  it('spends subscription credits before purchased ones and keeps the pools separate', () => {
    const ledger = createCreditLedger();
    ledger.grant({ orgId: 'org-1', pool: 'subscription', amount: 10, idempotencyKey: 'g1', at });
    ledger.grant({ orgId: 'org-1', pool: 'purchased', amount: 20, idempotencyKey: 'g2', at });
    ledger.reserve({ orgId: 'org-1', amount: 15, operation: 'video-1', idempotencyKey: 'r1', at });
    expect(ledger.balance('org-1')).toEqual({
      available: { subscription: 0, purchased: 15 },
      held: { subscription: 10, purchased: 5 },
    });
  });

  it('never lets concurrent reservations drive the balance negative', async () => {
    const ledger = createCreditLedger();
    ledger.grant({ orgId: 'org-1', pool: 'purchased', amount: 100, idempotencyKey: 'g', at });
    const attempts = Array.from({ length: 30 }, (_, i) =>
      Promise.resolve().then(() => ledger.reserve({ orgId: 'org-1', amount: 10, operation: `job-${i}`, idempotencyKey: `r-${i}`, at })),
    );
    const results = await Promise.allSettled(attempts);
    const accepted = results.filter((r) => r.status === 'fulfilled').length;
    const refused = results.filter((r) => r.status === 'rejected' && r.reason instanceof InsufficientCredits).length;
    expect(accepted).toBe(10);
    expect(refused).toBe(20);
    expect(ledger.balance('org-1').available.purchased).toBe(0);
  });

  it('deducts once for a duplicate request, returning the original reservation', () => {
    const ledger = createCreditLedger();
    ledger.grant({ orgId: 'org-1', pool: 'purchased', amount: 50, idempotencyKey: 'g', at });
    const first = ledger.reserve({ orgId: 'org-1', amount: 20, operation: 'video-1', idempotencyKey: 'req-7', at });
    const again = ledger.reserve({ orgId: 'org-1', amount: 20, operation: 'video-1', idempotencyKey: 'req-7', at });
    expect(again.id).toBe(first.id);
    expect(ledger.balance('org-1').available.purchased).toBe(30);
  });

  it('reconciles a failed generation to a released reservation, and a finished one to its actual cost', () => {
    const ledger = createCreditLedger();
    ledger.grant({ orgId: 'org-1', pool: 'purchased', amount: 50, idempotencyKey: 'g', at });
    const failed = ledger.reserve({ orgId: 'org-1', amount: 20, operation: 'video-fail', idempotencyKey: 'a', at });
    ledger.release({ reservationId: failed.id, idempotencyKey: 'a-release', at });
    expect(ledger.balance('org-1')).toEqual({ available: { subscription: 0, purchased: 50 }, held: { subscription: 0, purchased: 0 } });

    const done = ledger.reserve({ orgId: 'org-1', amount: 20, operation: 'video-ok', idempotencyKey: 'b', at });
    ledger.finalize({ reservationId: done.id, actual: 12, idempotencyKey: 'b-final', at });
    expect(ledger.balance('org-1')).toEqual({ available: { subscription: 0, purchased: 38 }, held: { subscription: 0, purchased: 0 } });
  });

  it('refuses a reservation larger than the balance, and writes nothing for it', () => {
    const ledger = createCreditLedger();
    ledger.grant({ orgId: 'org-1', pool: 'purchased', amount: 5, idempotencyKey: 'g', at });
    expect(() => ledger.reserve({ orgId: 'org-1', amount: 6, operation: 'batch', idempotencyKey: 'x', at })).toThrow(InsufficientCredits);
    expect(ledger.entries('org-1').map((e) => e.type)).toEqual(['grant']);
  });

  it('refuses to finalize a reservation for more than it held, or to finish one twice', () => {
    const ledger = createCreditLedger();
    ledger.grant({ orgId: 'org-1', pool: 'purchased', amount: 50, idempotencyKey: 'g', at });
    const res = ledger.reserve({ orgId: 'org-1', amount: 10, operation: 'v', idempotencyKey: 'r', at });
    expect(() => ledger.finalize({ reservationId: res.id, actual: 11, idempotencyKey: 'f1', at })).toThrow(/within the reservation/);
    ledger.finalize({ reservationId: res.id, actual: 10, idempotencyKey: 'f2', at });
    expect(() => ledger.release({ reservationId: res.id, idempotencyKey: 'r2', at })).toThrow(/already finalized/);
  });
});
