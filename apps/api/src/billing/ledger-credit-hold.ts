// Ledger-backed credit hold (EP-0905, guide section 9). Replaces the Phase 4 in-memory test implementation with the ledger's
// reserve, finalize and release flow. One credit is one US cent; this is an assumption to confirm with the owner before
// pricing is published. Each reservation uses the job id as its idempotency key, so retrying a job cannot hold credits twice.

import { type CreditHoldPort } from '../providers/credit-hold.ts';
import { type CreditLedger } from './credit-ledger.ts';

export function createLedgerCreditHold(ledger: CreditLedger, orgId: string, now: () => string): CreditHoldPort {
  // Maps the port's hold id to the ledger reservation id, so finalize and release address the right reservation.
  const holds = new Map<string, string>();
  let sequence = 0;

  return {
    reserve(jobId, amountUsdCents) {
      const reservation = ledger.reserve({ orgId, amount: amountUsdCents, operation: jobId, idempotencyKey: `job:${jobId}:reserve`, at: now() });
      sequence += 1;
      const holdId = `ledger-hold-${sequence}`;
      holds.set(holdId, reservation.id);
      return holdId;
    },
    finalize(holdId, actualUsdCents) {
      const reservationId = holds.get(holdId);
      if (!reservationId) throw new Error(`unknown credit hold ${holdId}`);
      ledger.finalize({ reservationId, actual: actualUsdCents, idempotencyKey: `${holdId}:finalize`, at: now() });
    },
    release(holdId) {
      const reservationId = holds.get(holdId);
      if (!reservationId) throw new Error(`unknown credit hold ${holdId}`);
      ledger.release({ reservationId, idempotencyKey: `${holdId}:release`, at: now() });
    },
  };
}
