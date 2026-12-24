// Credit ledger (EP-0904, guide section 9 and billing). Entries are append-only and carry explicit events: grant, reserve,
// consume, release, expire, refund and adjustment. Subscription and purchased credits are separate pools. Balances are
// derived from the entries and never edited. Every write carries an idempotency key, so a duplicate request changes nothing.
// A reservation is the only way to hold credits. Finalizing consumes the actual cost and releases the remainder, so a
// failed generation reconciles to a released reservation.

export const POOLS = ['subscription', 'purchased'] as const;
export type Pool = (typeof POOLS)[number];

export type LedgerEventType = 'grant' | 'reserve' | 'consume' | 'release' | 'expire' | 'refund' | 'adjustment';

export interface LedgerEntry {
  id: string;
  orgId: string;
  type: LedgerEventType;
  pool: Pool;
  amount: number; // whole credits, always positive except for adjustment, which may be negative
  reservationId: string | null;
  operation: string | null;
  idempotencyKey: string;
  at: string;
}

export interface Balance {
  available: Record<Pool, number>;
  held: Record<Pool, number>;
}

export class InsufficientCredits extends Error {
  constructor(requested: number, available: number) {
    super(`requested ${requested} credits but only ${available} are available`);
    this.name = 'InsufficientCredits';
  }
}

interface Reservation {
  id: string;
  orgId: string;
  operation: string;
  allocations: Array<{ pool: Pool; amount: number }>;
  state: 'held' | 'finalized' | 'released';
}

export interface CreditLedger {
  grant(input: { orgId: string; pool: Pool; amount: number; idempotencyKey: string; at: string }): LedgerEntry;
  reserve(input: { orgId: string; amount: number; operation: string; idempotencyKey: string; at: string }): Reservation;
  finalize(input: { reservationId: string; actual: number; idempotencyKey: string; at: string }): void;
  release(input: { reservationId: string; idempotencyKey: string; at: string }): void;
  balance(orgId: string): Balance;
  entries(orgId: string): readonly LedgerEntry[];
}

function assertWholeCredits(amount: number, label: string): void {
  if (!Number.isInteger(amount) || amount <= 0) throw new RangeError(`${label} must be a positive whole number of credits`);
}

export function createCreditLedger(): CreditLedger {
  const entries: LedgerEntry[] = [];
  const reservations = new Map<string, Reservation>();
  const byKey = new Map<string, LedgerEntry | Reservation>();
  let sequence = 0;
  const nextId = (prefix: string) => `${prefix}-${++sequence}`;

  const append = (entry: Omit<LedgerEntry, 'id'>): LedgerEntry => {
    const stored: LedgerEntry = { ...entry, id: nextId('entry') };
    entries.push(stored);
    return stored;
  };

  const balanceOf = (orgId: string): Balance => {
    const available = { subscription: 0, purchased: 0 } as Record<Pool, number>;
    const held = { subscription: 0, purchased: 0 } as Record<Pool, number>;
    for (const e of entries) {
      if (e.orgId !== orgId) continue;
      if (e.type === 'grant' || e.type === 'refund' || e.type === 'adjustment') available[e.pool] += e.amount;
      if (e.type === 'reserve') {
        available[e.pool] -= e.amount;
        held[e.pool] += e.amount;
      }
      if (e.type === 'release') {
        available[e.pool] += e.amount;
        held[e.pool] -= e.amount;
      }
      if (e.type === 'consume') held[e.pool] -= e.amount;
      if (e.type === 'expire') available[e.pool] -= e.amount;
    }
    return { available, held };
  };

  return {
    grant({ orgId, pool, amount, idempotencyKey, at }) {
      assertWholeCredits(amount, 'grant');
      const prior = byKey.get(idempotencyKey);
      if (prior && 'type' in prior) return prior;
      const entry = append({ orgId, type: 'grant', pool, amount, reservationId: null, operation: null, idempotencyKey, at });
      byKey.set(idempotencyKey, entry);
      return entry;
    },

    reserve({ orgId, amount, operation, idempotencyKey, at }) {
      assertWholeCredits(amount, 'reservation');
      const prior = byKey.get(idempotencyKey);
      if (prior && !('type' in prior)) return prior;

      // Subscription credits are spent first, then purchased. Nothing is written unless the whole amount is covered.
      const balance = balanceOf(orgId);
      const total = POOLS.reduce((sum, pool) => sum + balance.available[pool], 0);
      if (amount > total) throw new InsufficientCredits(amount, total);

      const id = nextId('res');
      const allocations: Array<{ pool: Pool; amount: number }> = [];
      let remaining = amount;
      for (const pool of POOLS) {
        const take = Math.min(remaining, balance.available[pool]);
        if (take > 0) {
          allocations.push({ pool, amount: take });
          append({ orgId, type: 'reserve', pool, amount: take, reservationId: id, operation, idempotencyKey: `${idempotencyKey}:${pool}`, at });
          remaining -= take;
        }
      }
      const reservation: Reservation = { id, orgId, operation, allocations, state: 'held' };
      reservations.set(id, reservation);
      byKey.set(idempotencyKey, reservation);
      return reservation;
    },

    finalize({ reservationId, actual, idempotencyKey, at }) {
      const reservation = reservations.get(reservationId);
      if (!reservation) throw new Error(`unknown reservation ${reservationId}`);
      if (byKey.get(idempotencyKey) === reservation) return;
      if (reservation.state !== 'held') throw new Error(`reservation ${reservationId} is already ${reservation.state}`);
      const reserved = reservation.allocations.reduce((sum, a) => sum + a.amount, 0);
      if (!Number.isInteger(actual) || actual < 0 || actual > reserved) throw new RangeError('actual cost must be within the reservation');

      let toConsume = actual;
      for (const { pool, amount } of reservation.allocations) {
        const consumed = Math.min(toConsume, amount);
        toConsume -= consumed;
        if (consumed > 0) append({ orgId: reservation.orgId, type: 'consume', pool, amount: consumed, reservationId, operation: reservation.operation, idempotencyKey: `${idempotencyKey}:consume:${pool}`, at });
        const remainder = amount - consumed;
        if (remainder > 0) append({ orgId: reservation.orgId, type: 'release', pool, amount: remainder, reservationId, operation: reservation.operation, idempotencyKey: `${idempotencyKey}:release:${pool}`, at });
      }
      reservation.state = 'finalized';
      byKey.set(idempotencyKey, reservation);
    },

    release({ reservationId, idempotencyKey, at }) {
      const reservation = reservations.get(reservationId);
      if (!reservation) throw new Error(`unknown reservation ${reservationId}`);
      if (byKey.get(idempotencyKey) === reservation) return;
      if (reservation.state !== 'held') throw new Error(`reservation ${reservationId} is already ${reservation.state}`);
      for (const { pool, amount } of reservation.allocations) {
        append({ orgId: reservation.orgId, type: 'release', pool, amount, reservationId, operation: reservation.operation, idempotencyKey: `${idempotencyKey}:${pool}`, at });
      }
      reservation.state = 'released';
      byKey.set(idempotencyKey, reservation);
    },

    balance: balanceOf,
    entries: (orgId) => entries.filter((e) => e.orgId === orgId),
  };
}
