// Credit reservation interface (EP-0404). The job lifecycle calls this port so the real
// ledger (Phase 9) plugs in without retrofitting. Only the in-memory implementation lives here.

export type HoldState = 'held' | 'finalized' | 'released';

export interface CreditHoldPort {
  reserve(jobId: string, amountUsdCents: number): string;
  finalize(holdId: string, actualUsdCents: number): void;
  release(holdId: string): void;
}

interface Hold {
  jobId: string;
  reservedUsdCents: number;
  state: HoldState;
}

export function createInMemoryCreditHold(): CreditHoldPort & { holdState(holdId: string): HoldState } {
  const holds = new Map<string, Hold>();
  let sequence = 0;

  const requireHeld = (holdId: string): Hold => {
    const hold = holds.get(holdId);
    if (!hold) throw new Error(`unknown credit hold ${holdId}`);
    if (hold.state !== 'held') throw new Error(`credit hold ${holdId} is already ${hold.state}`);
    return hold;
  };

  return {
    reserve(jobId, amountUsdCents) {
      if (!Number.isInteger(amountUsdCents) || amountUsdCents < 0) {
        throw new RangeError('reservation must be a non-negative integer number of cents');
      }
      sequence += 1;
      const holdId = `hold-${sequence}`;
      holds.set(holdId, { jobId, reservedUsdCents: amountUsdCents, state: 'held' });
      return holdId;
    },
    finalize(holdId, actualUsdCents) {
      const hold = requireHeld(holdId);
      if (!Number.isInteger(actualUsdCents) || actualUsdCents < 0 || actualUsdCents > hold.reservedUsdCents) {
        throw new RangeError('actual cost must be within the reserved amount');
      }
      hold.state = 'finalized';
    },
    release(holdId) {
      requireHeld(holdId).state = 'released';
    },
    holdState(holdId) {
      const hold = holds.get(holdId);
      if (!hold) throw new Error(`unknown credit hold ${holdId}`);
      return hold.state;
    },
  };
}
