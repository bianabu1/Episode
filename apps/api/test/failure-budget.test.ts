import { describe, expect, it } from 'vitest';
import { createFailureBudget } from '../src/failure-budget.ts';

describe('createFailureBudget', () => {
  const windowMs = 60_000;

  it('exhausts a key after maxFailures and not before', () => {
    const budget = createFailureBudget({ maxFailures: 3, windowMs });
    budget.recordFailure('a', 0);
    budget.recordFailure('a', 0);
    expect(budget.isExhausted('a', 0)).toBe(false);
    budget.recordFailure('a', 0);
    expect(budget.isExhausted('a', 0)).toBe(true);
  });

  it('isolates keys so one client cannot exhaust another', () => {
    const budget = createFailureBudget({ maxFailures: 1, windowMs });
    budget.recordFailure('a', 0);
    expect(budget.isExhausted('a', 0)).toBe(true);
    expect(budget.isExhausted('b', 0)).toBe(false);
  });

  it('resets once the rolling window has passed', () => {
    const budget = createFailureBudget({ maxFailures: 1, windowMs });
    budget.recordFailure('a', 0);
    expect(budget.isExhausted('a', windowMs - 1)).toBe(true);
    expect(budget.isExhausted('a', windowMs)).toBe(false);
  });

  it('stops tracking new keys when full instead of growing without bound', () => {
    const budget = createFailureBudget({ maxFailures: 1, windowMs, maxKeys: 2 });
    budget.recordFailure('a', 0);
    budget.recordFailure('b', 0);
    budget.recordFailure('c', 0);
    expect(budget.isExhausted('c', 0)).toBe(false);
  });
});
