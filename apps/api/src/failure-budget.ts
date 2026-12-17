// Counts failed logins per client key in a rolling window. It bounds how many guesses
// one client can make across all accounts, which stops password spraying.
// State is in memory, so each process keeps its own budget.
export interface FailureBudget {
  isExhausted(key: string, now?: number): boolean;
  recordFailure(key: string, now?: number): void;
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
    isExhausted(key, now = Date.now()) {
      const entry = entries.get(key);
      if (!entry || now - entry.windowStart >= options.windowMs) return false;
      return entry.count >= options.maxFailures;
    },
    recordFailure(key, now = Date.now()) {
      let entry = entries.get(key);
      if (!entry || now - entry.windowStart >= options.windowMs) {
        if (!entry && entries.size >= maxKeys) prune(now);
        // Refuse to track new keys once full, so the map cannot grow without bound.
        if (!entry && entries.size >= maxKeys) return;
        entry = { count: 0, windowStart: now };
        entries.set(key, entry);
      }
      entry.count += 1;
    },
  };
}
