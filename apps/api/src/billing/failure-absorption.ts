// Failure classification and absorption (EP-0911, guide section 9 and billing). A failure is classified once, into one of
// five classes. The approved policy matrix then decides what happens to the reserved credits and who bears the cost. The
// matrix is an input, not a default: the owner approves the money treatment of each class, and a matrix that leaves any
// class out is refused. Cost of failure is reported per provider, model and content type.

import { type ErrorKind } from '../providers/adapter-contract.ts';

export const FAILURE_CLASSES = ['provider', 'platform', 'quality_rejection', 'customer_requested', 'invalid_input'] as const;
export type FailureClass = (typeof FAILURE_CLASSES)[number];

// Provider errors and the platform's own errors are separate classes, so a platform fault is never charged to the customer.
export function classifyFailure(input: { kind: ErrorKind | 'platform_error' | 'quality_rejected' | 'customer_cancelled' }): FailureClass {
  switch (input.kind) {
    case 'invalid_request':
      return 'invalid_input';
    case 'content_rejected':
    case 'quality_rejected':
      return 'quality_rejection';
    case 'customer_cancelled':
      return 'customer_requested';
    case 'platform_error':
      return 'platform';
    case 'auth':
    case 'rate_limited':
    case 'timeout':
    case 'unavailable':
    case 'unknown':
      return 'provider';
  }
}

export type CreditTreatment = 'release_all' | 'charge_actual' | 'charge_estimate';
export type CostBearer = 'platform' | 'customer' | 'provider_credit';

export interface AbsorptionRule {
  credits: CreditTreatment;
  costBearer: CostBearer;
}

export type PolicyMatrix = Readonly<Record<FailureClass, AbsorptionRule>>;

export function validateMatrix(matrix: Partial<Record<FailureClass, AbsorptionRule>>): string[] {
  const problems: string[] = [];
  for (const cls of FAILURE_CLASSES) {
    const rule = matrix[cls];
    if (rule === undefined) problems.push(`no approved rule for failure class ${cls}`);
    else if (rule.costBearer === 'customer' && rule.credits === 'release_all') {
      problems.push(`failure class ${cls} charges the customer but releases all credits`);
    }
  }
  return problems;
}

export function requireMatrix(matrix: Partial<Record<FailureClass, AbsorptionRule>>): PolicyMatrix {
  const missing = validateMatrix(matrix);
  if (missing.length > 0) throw new Error(missing.join('; '));
  return matrix as PolicyMatrix;
}

export interface FailureEvent {
  jobId: string;
  provider: string;
  model: string;
  contentType: string;
  kind: Parameters<typeof classifyFailure>[0]['kind'];
  reservedCredits: number;
  actualCredits: number; // what the provider actually consumed, or the estimate when unknown
}

export interface Settlement {
  jobId: string;
  failureClass: FailureClass;
  chargedCredits: number;
  releasedCredits: number;
  costBearer: CostBearer;
  unrecoveredCredits: number; // cost the platform or provider bears, not the customer
}

export function settleFailure(event: FailureEvent, matrix: PolicyMatrix): Settlement {
  const failureClass = classifyFailure({ kind: event.kind });
  const rule = matrix[failureClass];
  const charged =
    rule.credits === 'release_all'
      ? 0
      : rule.credits === 'charge_actual'
        ? Math.min(event.actualCredits, event.reservedCredits)
        : event.reservedCredits;
  // What the provider consumed that the customer was not charged for is the loss, whoever the policy assigns it to.
  const unrecoveredCredits = Math.max(0, event.actualCredits - charged);
  return {
    jobId: event.jobId,
    failureClass,
    chargedCredits: charged,
    releasedCredits: event.reservedCredits - charged,
    costBearer: rule.costBearer,
    unrecoveredCredits,
  };
}

// Cost of failure, grouped by provider, model and content type (EP-0911 acceptance).
export function failureCostReport(settlements: ReadonlyArray<Settlement & { provider: string; model: string; contentType: string }>): Array<{
  provider: string;
  model: string;
  contentType: string;
  unrecoveredCredits: number;
}> {
  const totals = new Map<string, { provider: string; model: string; contentType: string; unrecoveredCredits: number }>();
  for (const s of settlements) {
    const key = `${s.provider}|${s.model}|${s.contentType}`;
    const row = totals.get(key) ?? { provider: s.provider, model: s.model, contentType: s.contentType, unrecoveredCredits: 0 };
    row.unrecoveredCredits += s.unrecoveredCredits;
    totals.set(key, row);
  }
  return [...totals.values()].sort((a, b) => a.provider.localeCompare(b.provider) || a.model.localeCompare(b.model) || a.contentType.localeCompare(b.contentType));
}
