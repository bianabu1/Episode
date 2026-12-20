import type { SqlClient } from '@episode/db';

export const PAID_PLAN_KEYS = ['solo', 'team', 'agency'] as const;
export type PaidPlanKey = (typeof PAID_PLAN_KEYS)[number];

export interface SubscriptionView {
  planKey: string;
  status: string;
  trialEndsAt: Date;
  trialCapMicros: number;
  trialUsedMicros: number;
  trialRemainingMicros: number;
}

interface SubscriptionRow {
  plan_key: string;
  status: string;
  trial_ends_at: Date;
  trial_cap_micros: string | number;
  trial_used_micros: string | number;
}

// bigint columns arrive as strings from pg. The trial cap is a few dollars in micros, far below
// Number.MAX_SAFE_INTEGER, so converting with Number is exact.
export async function getSubscription(
  client: SqlClient,
  input: { tokenHash: string; orgId: string }
): Promise<SubscriptionView> {
  const result = await client.query<SubscriptionRow>('SELECT * FROM get_subscription($1, $2)', [
    input.tokenHash,
    input.orgId,
  ]);
  const row = result.rows[0]!;
  const cap = Number(row.trial_cap_micros);
  const used = Number(row.trial_used_micros);
  return {
    planKey: row.plan_key,
    status: row.status,
    trialEndsAt: new Date(row.trial_ends_at),
    trialCapMicros: cap,
    trialUsedMicros: used,
    trialRemainingMicros: Math.max(cap - used, 0),
  };
}

// Throws 42501 for non-owners, 22023 for unknown plans, 55000 for suspended or canceled subscriptions.
export async function changePlan(
  client: SqlClient,
  input: { tokenHash: string; orgId: string; planKey: PaidPlanKey }
): Promise<void> {
  await client.query('SELECT change_plan($1, $2, $3)', [input.tokenHash, input.orgId, input.planKey]);
}
