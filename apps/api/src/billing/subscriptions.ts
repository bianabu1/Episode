// Subscriptions and entitlements (EP-0903, guide section 9 and billing). Entitlements are never stored as the source of truth.
// They are recomputed from subscription events alone, so the same events always give the same entitlements. A payment event
// that has already been applied is ignored, so a repeated webhook never grants or charges twice.

export type SubscriptionEvent =
  | { type: 'subscribed'; eventId: string; plan: string; addOns: readonly string[]; at: string }
  | { type: 'trial_started'; eventId: string; plan: string; days: number; at: string }
  | { type: 'plan_changed'; eventId: string; plan: string; at: string }
  | { type: 'add_on_added'; eventId: string; addOn: string; at: string }
  | { type: 'add_on_removed'; eventId: string; addOn: string; at: string }
  | { type: 'cancelled'; eventId: string; at: string };

export interface Entitlements {
  plan: string | null;
  addOns: string[];
  status: 'none' | 'trialing' | 'active' | 'cancelled';
}

// Applies events in order, skipping any event id already applied. Pure: the result depends only on the events.
export function computeEntitlements(events: readonly SubscriptionEvent[]): Entitlements {
  const seen = new Set<string>();
  let plan: string | null = null;
  let addOns = new Set<string>();
  let status: Entitlements['status'] = 'none';
  for (const event of events) {
    if (seen.has(event.eventId)) continue;
    seen.add(event.eventId);
    switch (event.type) {
      case 'subscribed':
        plan = event.plan;
        addOns = new Set(event.addOns);
        status = 'active';
        break;
      case 'trial_started':
        plan = event.plan;
        status = 'trialing';
        break;
      case 'plan_changed':
        plan = event.plan;
        break;
      case 'add_on_added':
        addOns.add(event.addOn);
        break;
      case 'add_on_removed':
        addOns.delete(event.addOn);
        break;
      case 'cancelled':
        status = 'cancelled';
        break;
    }
  }
  return { plan, addOns: [...addOns].sort(), status };
}

// A charge is allowed once per billing period and per plan. A repeated request for the same period is refused.
export function chargeKey(subscriptionId: string, periodStart: string, plan: string): string {
  return `${subscriptionId}:${periodStart}:${plan}`;
}

export function shouldCharge(chargedKeys: ReadonlySet<string>, key: string): boolean {
  return !chargedKeys.has(key);
}
