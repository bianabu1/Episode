import { describe, expect, it } from 'vitest';
import { createFailureBudget } from '../src/failure-budget.ts';

describe('createFailureBudget', () => {
  const windowMs = 60_000;

  it('allows exactly maxFailures reservations, then refuses', () => {
    const budget = createFailureBudget({ maxFailures: 3, windowMs });
    expect([0, 1, 2].map(() => budget.tryAcquire('a', 0))).toEqual([true, true, true]);
    expect(budget.tryAcquire('a', 0)).toBe(false);
  });

  it('refunds a reservation released after a successful login', () => {
    const budget = createFailureBudget({ maxFailures: 1, windowMs });
    expect(budget.tryAcquire('a', 0)).toBe(true);
    budget.release('a');
    expect(budget.tryAcquire('a', 0)).toBe(true);
  });

  it('isolates keys so one client cannot exhaust another', () => {
    const budget = createFailureBudget({ maxFailures: 1, windowMs });
    expect(budget.tryAcquire('a', 0)).toBe(true);
    expect(budget.tryAcquire('a', 0)).toBe(false);
    expect(budget.tryAcquire('b', 0)).toBe(true);
  });

  it('resets once the rolling window has passed', () => {
    const budget = createFailureBudget({ maxFailures: 1, windowMs });
    expect(budget.tryAcquire('a', 0)).toBe(true);
    expect(budget.tryAcquire('a', windowMs - 1)).toBe(false);
    expect(budget.tryAcquire('a', windowMs)).toBe(true);
  });

  it('fails closed for new keys when the table is full of live keys', () => {
    const budget = createFailureBudget({ maxFailures: 1, windowMs, maxKeys: 2 });
    expect(budget.tryAcquire('a', 0)).toBe(true);
    expect(budget.tryAcquire('b', 0)).toBe(true);
    expect(budget.tryAcquire('c', 0)).toBe(false);
    // Tracked keys keep their budget, so flooding the table cannot reset them.
    expect(budget.tryAcquire('a', 0)).toBe(false);
  });

  it('frees space from expired keys before refusing a new key', () => {
    const budget = createFailureBudget({ maxFailures: 1, windowMs, maxKeys: 1 });
    expect(budget.tryAcquire('a', 0)).toBe(true);
    expect(budget.tryAcquire('b', windowMs)).toBe(true);
  });
});
