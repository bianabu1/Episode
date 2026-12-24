// Ad budget handling (EP-0806, guide section 8). Paid promotion spends the customer's money directly, so every campaign budget runs
// through the same guards as generation (EP-0910). A campaign stops spending when its budget is reached, and a spend change needs
// approval above the approval threshold. The platform reports the spend it made, and that spend is reconciled against the ledger.

export interface AdCampaign {
  id: string;
  budgetCents: number;
  spentCents: number;
  dailyCapCents: number;
  spentTodayCents: number;
}

export interface SpendDecision {
  allowedCents: number;
  decision: 'allow' | 'cap_reached' | 'budget_exhausted';
}

export function nextSpend(campaign: AdCampaign, requestedCents: number): SpendDecision {
  if (requestedCents < 0 || !Number.isInteger(requestedCents)) throw new RangeError('spend must be a whole, non-negative number of cents');
  const remainingBudget = campaign.budgetCents - campaign.spentCents;
  if (remainingBudget <= 0) return { allowedCents: 0, decision: 'budget_exhausted' };
  const remainingToday = campaign.dailyCapCents - campaign.spentTodayCents;
  if (remainingToday <= 0) return { allowedCents: 0, decision: 'cap_reached' };
  const allowed = Math.min(requestedCents, remainingBudget, remainingToday);
  return { allowedCents: allowed, decision: allowed === requestedCents ? 'allow' : allowed === remainingBudget ? 'budget_exhausted' : 'cap_reached' };
}

export function budgetChangeNeedsApproval(currentCents: number, newCents: number, approvalThresholdCents: number): boolean {
  return Math.abs(newCents - currentCents) > approvalThresholdCents;
}
