// Customer-facing billing and credits (EP-0908, guide section 9). The customer sees credits, not internal costs: balances by
// pool, and a history of what each credit movement was for. Provider costs, margins, routing and internal reservation keys
// never appear. The view is built from an allow-list of fields, so a new ledger field is hidden until someone exposes it.

import { type Balance, type LedgerEntry } from './credit-ledger.ts';

export interface CustomerCreditLine {
  date: string;
  description: string;
  credits: number;
  direction: 'added' | 'used' | 'returned';
}

const DESCRIPTIONS: Record<LedgerEntry['type'], string> = {
  grant: 'Credits added',
  refund: 'Credits refunded',
  adjustment: 'Credit adjustment',
  reserve: 'Credits reserved for a generation',
  consume: 'Credits used',
  release: 'Unused reserved credits returned',
  expire: 'Credits expired',
};

export function customerBalance(balance: Balance): { subscriptionCredits: number; purchasedCredits: number; reservedCredits: number } {
  return {
    subscriptionCredits: balance.available.subscription,
    purchasedCredits: balance.available.purchased,
    reservedCredits: balance.held.subscription + balance.held.purchased,
  };
}

export function customerHistory(entries: readonly LedgerEntry[]): CustomerCreditLine[] {
  return entries.map((e) => ({
    date: e.at.slice(0, 10),
    description: DESCRIPTIONS[e.type],
    credits: e.amount,
    direction: e.type === 'grant' || e.type === 'refund' || e.type === 'adjustment' ? 'added' : e.type === 'release' ? 'returned' : 'used',
  }));
}
