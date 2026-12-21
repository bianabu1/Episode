import { describe, expect, it } from 'vitest';
import type { AdapterError } from '../src/providers/adapter-contract.ts';
import { createInMemoryCreditHold } from '../src/providers/credit-hold.ts';
import {
  IllegalJobTransitionError,
  type JobState,
  decideRetry,
  isTerminal,
  transition,
  type RetryPolicy,
} from '../src/providers/job-lifecycle.ts';

const policy: RetryPolicy = { maxAttempts: 3, baseDelayMs: 100, maxDelayMs: 1000 };
const midJitter = () => 0.5;

const rateLimited: AdapterError = {
  kind: 'rate_limited',
  retry: 'retry_after',
  retryAfterMs: 5000,
  message: 'rate limited',
};
const timeoutAfterSubmit: AdapterError = {
  kind: 'timeout',
  retry: 'reconcile_first',
  message: 'timed out',
};
const invalidOutput: AdapterError = { kind: 'invalid_request', retry: 'terminal', message: 'bad output' };

describe('job state machine', () => {
  it('follows the happy path to finalized', () => {
    let state: JobState = 'validated';
    for (const next of ['reserved', 'dispatched', 'awaiting_result', 'output_validated', 'finalized'] as const) {
      state = transition(state, next);
    }
    expect(state).toBe('finalized');
    expect(isTerminal(state)).toBe(true);
  });

  it('rejects a transition that skips a stage', () => {
    expect(() => transition('reserved', 'finalized')).toThrow(IllegalJobTransitionError);
  });

  it('keeps terminal states terminal', () => {
    expect(() => transition('failed', 'dispatched')).toThrow(IllegalJobTransitionError);
    expect(() => transition('cancelled', 'reserved')).toThrow(IllegalJobTransitionError);
  });
});

describe('retry decisions', () => {
  it('honors the provider retry window as a floor on rate limits', () => {
    const decision = decideRetry(1, rateLimited, policy, midJitter);
    expect(decision).toEqual({ action: 'retry', delayMs: 5000 });
  });

  it('requires reconciliation before retrying a timeout after submission', () => {
    expect(decideRetry(1, timeoutAfterSubmit, policy, midJitter)).toEqual({
      action: 'reconcile_then_retry',
    });
  });

  it('never retries a terminal error', () => {
    expect(decideRetry(1, invalidOutput, policy, midJitter)).toEqual({
      action: 'give_up',
      reason: 'terminal',
    });
  });

  it('stops once the bounded attempt count is reached', () => {
    const retryable: AdapterError = { kind: 'unavailable', retry: 'retryable', message: 'down' };
    expect(decideRetry(3, retryable, policy, midJitter)).toEqual({
      action: 'give_up',
      reason: 'attempts_exhausted',
    });
  });

  it('uses capped exponential backoff with jitter', () => {
    const retryable: AdapterError = { kind: 'unavailable', retry: 'retryable', message: 'down' };
    // Attempt 2 ceiling is 200ms; jitter 0.5 gives 100ms.
    expect(decideRetry(2, retryable, policy, midJitter)).toEqual({ action: 'retry', delayMs: 100 });
    // Attempt 10 is capped at maxDelayMs (1000); jitter 0.5 gives 500ms.
    const capped = { ...policy, maxAttempts: 20 };
    expect(decideRetry(10, retryable, capped, midJitter)).toEqual({ action: 'retry', delayMs: 500 });
  });

  it('rejects policies that would disable the attempts ceiling', () => {
    const retryable: AdapterError = { kind: 'unavailable', retry: 'retryable', message: 'down' };
    for (const bad of [
      { ...policy, maxAttempts: Number.NaN },
      { ...policy, maxAttempts: Number.POSITIVE_INFINITY },
      { ...policy, baseDelayMs: Number.NaN },
      { ...policy, maxDelayMs: Number.POSITIVE_INFINITY },
      { ...policy, baseDelayMs: -1 },
    ]) {
      expect(() => decideRetry(1, retryable, bad, midJitter)).toThrow(RangeError);
    }
    expect(() => decideRetry(Number.NaN, retryable, policy, midJitter)).toThrow(RangeError);
  });

  it('ignores untrusted provider retry windows and caps them at the timer limit', () => {
    const nan: AdapterError = { kind: 'rate_limited', retry: 'retry_after', retryAfterMs: Number.NaN, message: 'slow' };
    expect(decideRetry(1, nan, policy, midJitter)).toEqual({ action: 'retry', delayMs: 50 });
    const huge: AdapterError = { kind: 'rate_limited', retry: 'retry_after', retryAfterMs: 1e12, message: 'slow' };
    expect(decideRetry(1, huge, policy, midJitter)).toEqual({ action: 'retry', delayMs: 2 ** 31 - 1 });
    const infinite: AdapterError = { kind: 'rate_limited', retry: 'retry_after', retryAfterMs: Number.POSITIVE_INFINITY, message: 'slow' };
    expect(decideRetry(1, infinite, policy, midJitter)).toEqual({ action: 'retry', delayMs: 50 });
  });
});

describe('credit hold on failure', () => {
  it('releases the reservation when a job fails before finalization', () => {
    const credits = createInMemoryCreditHold();
    const holdId = credits.reserve('job-1', 500);
    expect(credits.holdState(holdId)).toBe('held');

    credits.release(holdId);
    expect(credits.holdState(holdId)).toBe('released');
    expect(() => credits.finalize(holdId, 100)).toThrow(/already released/);
  });

  it('rejects finalizing for more than the reserved amount', () => {
    const credits = createInMemoryCreditHold();
    const holdId = credits.reserve('job-2', 300);
    expect(() => credits.finalize(holdId, 301)).toThrow(RangeError);
    credits.finalize(holdId, 300);
    expect(credits.holdState(holdId)).toBe('finalized');
  });
});
