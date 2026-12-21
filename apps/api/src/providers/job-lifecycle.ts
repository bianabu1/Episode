import type { AdapterError } from './adapter-contract.ts';

// Pure generation-job state machine and retry policy (EP-0403). No I/O: the persisted
// runner calls these functions and stores the resulting state.

export const JOB_STATES = [
  'validated',
  'reserved',
  'dispatched',
  'awaiting_result',
  'output_validated',
  'finalized',
  'failed',
  'cancelled',
] as const;

export type JobState = (typeof JOB_STATES)[number];

const TRANSITIONS: Readonly<Record<JobState, readonly JobState[]>> = {
  validated: ['reserved', 'failed'],
  reserved: ['dispatched', 'failed', 'cancelled'],
  dispatched: ['awaiting_result', 'failed', 'cancelled'],
  awaiting_result: ['output_validated', 'failed', 'cancelled'],
  output_validated: ['finalized', 'failed'],
  finalized: [],
  failed: [],
  cancelled: [],
};

export class IllegalJobTransitionError extends Error {
  constructor(readonly from: JobState, readonly to: JobState) {
    super(`illegal job transition ${from} -> ${to}`);
    this.name = 'IllegalJobTransitionError';
  }
}

export function canTransition(from: JobState, to: JobState): boolean {
  return TRANSITIONS[from].includes(to);
}

export function transition(from: JobState, to: JobState): JobState {
  if (!canTransition(from, to)) throw new IllegalJobTransitionError(from, to);
  return to;
}

export function isTerminal(state: JobState): boolean {
  return TRANSITIONS[state].length === 0;
}

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export type RetryDecision =
  | { action: 'retry'; delayMs: number }
  | { action: 'reconcile_then_retry' }
  | { action: 'give_up'; reason: 'terminal' | 'attempts_exhausted' };

// `attempt` is the 1-based number of the attempt that just failed. `random` returns a value
// in [0, 1) and is injected so tests are deterministic.
//
// A timeout after submission is an unknown outcome. The job must be reconciled with the
// provider before any retry, so the decision is never a plain retry for `reconcile_first`.
// Node's setTimeout overflows above this value and fires immediately.
const MAX_TIMER_MS = 2 ** 31 - 1;

export function decideRetry(
  attempt: number,
  error: AdapterError,
  policy: RetryPolicy,
  random: () => number,
): RetryDecision {
  // Invalid inputs throw rather than fall through: NaN comparisons are always false, which
  // would otherwise remove the attempts ceiling.
  if (!Number.isInteger(attempt) || attempt < 1) throw new RangeError('attempt must be a positive integer');
  if (!Number.isInteger(policy.maxAttempts) || policy.maxAttempts < 1) {
    throw new RangeError('maxAttempts must be a positive integer');
  }
  if (!isNonNegativeFinite(policy.baseDelayMs) || !isNonNegativeFinite(policy.maxDelayMs)) {
    throw new RangeError('retry delays must be finite and non-negative');
  }

  if (error.retry === 'terminal') return { action: 'give_up', reason: 'terminal' };
  if (attempt >= policy.maxAttempts) return { action: 'give_up', reason: 'attempts_exhausted' };
  if (error.retry === 'reconcile_first') return { action: 'reconcile_then_retry' };

  // Full jitter: a random delay in [0, min(cap, base * 2^(attempt-1))).
  const ceiling = Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** (attempt - 1));
  const jittered = Math.floor(random() * ceiling);
  // A provider retry window is a floor, not a suggestion. Untrusted values are clamped.
  const rawFloor = error.retry === 'retry_after' ? error.retryAfterMs : undefined;
  const providerFloor = isNonNegativeFinite(rawFloor) ? Math.min(rawFloor, MAX_TIMER_MS) : 0;
  return { action: 'retry', delayMs: Math.min(MAX_TIMER_MS, Math.max(providerFloor, jittered)) };
}

function isNonNegativeFinite(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
