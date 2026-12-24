import { describe, expect, it } from 'vitest';
import { type Notice, planNotifications } from '../src/collaboration/notifications.ts';
import { budgetChangeNeedsApproval, nextSpend } from '../src/billing/ad-budget.ts';
import { invoiceByClient } from '../src/billing/agency-finance.ts';

// EP-0708: duplicates are sent once, a person without permission is not notified, and quiet hours hold only non-urgent notices.
// EP-0806: spend stops at the budget and the daily cap; a large budget change needs approval.
// EP-0909: each client's total equals its pass-through cost plus the agency fee, with fees shown separately.

describe('collaboration notifications (EP-0708)', () => {
  const notice = (overrides: Partial<Notice>): Notice => ({ eventId: 'e1', kind: 'approval_requested', recipient: 'client', assetId: 'a1', urgent: false, ...overrides });
  const canAct = (recipient: string) => recipient !== 'former-member';

  it('sends a duplicate once, and never to someone without permission', () => {
    const plan = planNotifications({
      notices: [notice({}), notice({}), notice({ recipient: 'former-member' })],
      canAct,
      quietHours: false,
    });
    expect(plan.send).toHaveLength(1);
    expect(plan.suppressed.map((s) => s.reason)).toEqual(['duplicate', 'no_permission']);
  });

  it('holds non-urgent notices during quiet hours, and still sends urgent ones', () => {
    const plan = planNotifications({
      notices: [notice({ eventId: 'e2', urgent: false }), notice({ eventId: 'e3', kind: 'deadline_near', urgent: true })],
      canAct,
      quietHours: true,
    });
    expect(plan.held.map((n) => n.eventId)).toEqual(['e2']);
    expect(plan.send.map((n) => n.eventId)).toEqual(['e3']);
  });
});

describe('ad budget handling (EP-0806)', () => {
  const campaign = { id: 'c1', budgetCents: 100_000, spentCents: 90_000, dailyCapCents: 5_000, spentTodayCents: 1_000 };

  it('stops at the daily cap, and at the remaining budget', () => {
    expect(nextSpend(campaign, 3_000)).toEqual({ allowedCents: 3_000, decision: 'allow' });
    expect(nextSpend(campaign, 9_000)).toEqual({ allowedCents: 4_000, decision: 'cap_reached' });
    expect(nextSpend({ ...campaign, spentTodayCents: 0 }, 20_000)).toEqual({ allowedCents: 5_000, decision: 'cap_reached' });
    expect(nextSpend({ ...campaign, spentCents: 100_000 }, 1)).toEqual({ allowedCents: 0, decision: 'budget_exhausted' });
  });

  it('needs approval for a budget change above the threshold', () => {
    expect(budgetChangeNeedsApproval(100_000, 115_000, 25_000)).toBe(false);
    expect(budgetChangeNeedsApproval(100_000, 200_000, 25_000)).toBe(true);
  });
});

describe('agency delivery finance (EP-0909)', () => {
  it('bills each client for its work plus the agency fee, and the total equals the parts', () => {
    const invoices = invoiceByClient([
      { clientId: 'acme', description: 'videos', passThroughCents: 10_000, marginBps: 2_000 },
      { clientId: 'acme', description: 'stills', passThroughCents: 2_500, marginBps: 2_000 },
      { clientId: 'beta', description: 'audio', passThroughCents: 4_000, marginBps: 1_000 },
    ]);
    expect(invoices).toEqual([
      { clientId: 'acme', passThroughCents: 12_500, agencyFeeCents: 2_500, totalCents: 15_000 },
      { clientId: 'beta', passThroughCents: 4_000, agencyFeeCents: 400, totalCents: 4_400 },
    ]);
    for (const invoice of invoices) expect(invoice.totalCents).toBe(invoice.passThroughCents + invoice.agencyFeeCents);
  });
});
