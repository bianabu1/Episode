// Limits attempts per client key in a rolling window. Each attempt is reserved before
// the password is checked, so a burst cannot overshoot the budget. A successful login
// releases its reservation. When the key table is full, unknown keys are refused, so
// an attacker cannot evict tracked clients by flooding the table.
// State is in memory, so each process keeps its own budget.
export interface FailureBudget {
  tryAcquire(key: string, now?: number): boolean;
  release(key: string): void;
}

export function createFailureBudget(options: { maxFailures: number; windowMs: number; maxKeys?: number }): FailureBudget {
  const maxKeys = options.maxKeys ?? 50_000;
  const entries = new Map<string, { count: number; windowStart: number }>();

  function prune(now: number): void {
    for (const [key, entry] of entries) {
      if (now - entry.windowStart >= options.windowMs) entries.delete(key);
    }
  }

  return {
    tryAcquire(key, now = Date.now()) {
      let entry = entries.get(key);
      if (entry && now - entry.windowStart >= options.windowMs) {
        entries.delete(key);
        entry = undefined;
      }
      if (!entry) {
        if (entries.size >= maxKeys) prune(now);
        if (entries.size >= maxKeys) return false;
        entry = { count: 0, windowStart: now };
        entries.set(key, entry);
      }
      if (entry.count >= options.maxFailures) return false;
      entry.count += 1;
      return true;
    },
    release(key) {
      const entry = entries.get(key);
      if (entry && entry.count > 0) entry.count -= 1;
    },
  };
}
