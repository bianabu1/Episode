// Budget guards and pre-run approval (EP-0910, EP-0415, guide section 9 and billing). A guard limits spend at one scope
// (job, episode, series, customer, task, workflow, campaign, day, tenant, provider or platform). Each guard warns, requires
// approval, or blocks. A batch is checked before its first provider call: if the credits or a guard cannot cover it, nothing
// is dispatched. During a batch, the remaining forecast is re-checked after every item, and an overrun pauses the batch so a
// person can decide.

export const GUARD_SCOPES = [
  'job',
  'episode',
  'series',
  'customer',
  'task',
  'workflow',
  'campaign',
  'day',
  'tenant',
  'provider',
  'platform',
] as const;
export type GuardScope = (typeof GUARD_SCOPES)[number];
export type GuardMode = 'warn' | 'require_approval' | 'block';

export interface Guard {
  scope: GuardScope;
  key: string; // the specific job, episode, series, and so on
  limitCredits: number;
  mode: GuardMode;
}

export type Verdict = 'allow' | 'warn' | 'require_approval' | 'block';
const SEVERITY: Record<Verdict, number> = { allow: 0, warn: 1, require_approval: 2, block: 3 };

// The most severe breached guard decides. A guard is breached when the projected spend exceeds its limit.
export function evaluateGuards(
  guards: readonly Guard[],
  spentFor: (scope: GuardScope, key: string) => number,
  projectedAdditionalCredits: number,
): { verdict: Verdict; breached: Guard[] } {
  const breached = guards.filter((g) => spentFor(g.scope, g.key) + projectedAdditionalCredits > g.limitCredits);
  let verdict: Verdict = 'allow';
  for (const guard of breached) {
    const candidate: Verdict = guard.mode;
    if (SEVERITY[candidate] > SEVERITY[verdict]) verdict = candidate;
  }
  return { verdict, breached };
}

// Reservation at a chosen percentile of observed costs (nearest rank). Used as the pre-run reservation (EP-0910).
export function percentile(samples: readonly number[], p: number): number {
  if (samples.length === 0) throw new RangeError('no samples to take a percentile from');
  if (p <= 0 || p > 1) throw new RangeError('percentile must be in (0, 1]');
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.ceil(p * sorted.length) - 1]!;
}

export interface BatchItem {
  id: string;
  forecastCredits: number;
}

export type BatchOutcome =
  | { status: 'blocked'; reason: string; invoked: 0 }
  | { status: 'awaiting_approval'; invoked: 0; breached: Guard[] }
  | { status: 'paused_for_approval'; invoked: number; remainingForecast: number; breached: Guard[] }
  | { status: 'completed'; invoked: number; warnings: Guard[] };

export async function dispatchBatch(input: {
  items: readonly BatchItem[];
  availableCredits: number;
  guards: readonly Guard[];
  spentFor: (scope: GuardScope, key: string) => number;
  approved: boolean;
  invoke: (item: BatchItem) => Promise<{ actualCredits: number }>;
}): Promise<BatchOutcome> {
  const total = input.items.reduce((sum, item) => sum + item.forecastCredits, 0);
  if (total > input.availableCredits) {
    return { status: 'blocked', reason: `batch needs ${total} credits but ${input.availableCredits} are available`, invoked: 0 };
  }

  const upfront = evaluateGuards(input.guards, input.spentFor, total);
  if (upfront.verdict === 'block') return { status: 'blocked', reason: 'a spending guard blocks this batch', invoked: 0 };
  if (upfront.verdict === 'require_approval' && !input.approved) {
    return { status: 'awaiting_approval', invoked: 0, breached: upfront.breached };
  }

  const warnings: Guard[] = [...(upfront.verdict === 'warn' ? upfront.breached : [])];
  let spentInBatch = 0;
  let invoked = 0;
  for (let index = 0; index < input.items.length; index += 1) {
    const item = input.items[index]!;
    const result = await input.invoke(item);
    spentInBatch += result.actualCredits;
    invoked += 1;

    // Mid-run re-forecast: the cost per item observed so far, projected over the items still to run, added to what is
    // already spent. An overrun shows here even when the original forecast looked fine.
    const remainingCount = input.items.length - invoked;
    const reForecast = Math.ceil((spentInBatch / invoked) * remainingCount);
    const projection = evaluateGuards(input.guards, (scope, key) => input.spentFor(scope, key) + spentInBatch, reForecast);
    if ((projection.verdict === 'require_approval' || projection.verdict === 'block') && remainingCount > 0) {
      return { status: 'paused_for_approval', invoked, remainingForecast: reForecast, breached: projection.breached };
    }
    if (projection.verdict === 'warn') warnings.push(...projection.breached);
  }
  return { status: 'completed', invoked, warnings };
}
