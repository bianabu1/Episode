// Allocation keys and profitability (EP-0912, guide section 9 and billing). Shared infrastructure and storage cost is split
// by a documented allocation key. Margin is computed per customer, plan and usage type, and an alert fires below the margin
// floor. Profitability must reconcile to the ledger and to provider invoices within a stated tolerance; anything that does
// not match is flagged rather than absorbed.

export type AllocationKey = 'usage_share' | 'storage_share' | 'equal';

export const ALLOCATION_KEYS: Record<AllocationKey, string> = {
  usage_share: 'split by each customer share of billed generation credits',
  storage_share: 'split by each customer share of stored bytes',
  equal: 'split equally across active customers',
};

export function allocateShared(totalCents: number, shares: Readonly<Record<string, number>>, key: AllocationKey): Record<string, number> {
  const ids = Object.keys(shares);
  if (ids.length === 0) throw new RangeError('no customers to allocate to');
  const weights = key === 'equal' ? Object.fromEntries(ids.map((id) => [id, 1])) : shares;
  const total = ids.reduce((sum, id) => sum + (weights[id] ?? 0), 0);
  if (total <= 0) throw new RangeError('allocation weights must sum to more than zero');
  // Largest remainder keeps the allocated amounts equal to the total, to the cent.
  const exact = ids.map((id) => ({ id, raw: (totalCents * (weights[id] ?? 0)) / total }));
  const result: Record<string, number> = Object.fromEntries(exact.map((e) => [e.id, Math.floor(e.raw)]));
  let remainder = totalCents - Object.values(result).reduce((sum, v) => sum + v, 0);
  for (const e of [...exact].sort((a, b) => b.raw - Math.floor(b.raw) - (a.raw - Math.floor(a.raw)))) {
    if (remainder <= 0) break;
    result[e.id] = result[e.id]! + 1;
    remainder -= 1;
  }
  return result;
}

export interface MarginSnapshot {
  customerId: string;
  plan: string;
  usageType: string;
  revenueCents: number;
  costCents: number;
}

export function marginPercent(snapshot: MarginSnapshot): number | null {
  if (snapshot.revenueCents <= 0) return null;
  return ((snapshot.revenueCents - snapshot.costCents) / snapshot.revenueCents) * 100;
}

export function marginAlerts(snapshots: readonly MarginSnapshot[], floorPercent: number): string[] {
  return snapshots.flatMap((s) => {
    const margin = marginPercent(s);
    if (margin === null) return [`${s.customerId} ${s.usageType} has no revenue to measure margin against`];
    return margin < floorPercent ? [`${s.customerId} ${s.usageType} margin ${margin.toFixed(1)}% is below ${floorPercent}%`] : [];
  });
}

// Reconciles a figure to its counterpart within a tolerance. Anything outside the tolerance is returned as unmatched.
export function reconcile(input: {
  ledgerCents: number;
  invoiceCents: number;
  toleranceCents: number;
}): { matched: boolean; differenceCents: number } {
  const difference = input.ledgerCents - input.invoiceCents;
  return { matched: Math.abs(difference) <= input.toleranceCents, differenceCents: difference };
}
