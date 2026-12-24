// Loss-prevention controls (EP-0913, guide section 9 and billing). Each control stops a specific way money is lost
// without a person noticing: a retry storm, a runaway agent or run, storage growth past a quota, and an enterprise price
// below the agreed floor. Each control is a pure function, so it can be fired in a seeded test.

export interface RetryBreaker {
  allow(nowMs: number): boolean;
  readonly open: boolean;
}

// Trips when more than maxRetries retries happen inside windowMs. It stays open until the window has passed.
export function createRetryBreaker(options: { maxRetries: number; windowMs: number }): RetryBreaker {
  const retries: number[] = [];
  let openUntil = 0;
  return {
    allow(nowMs) {
      if (nowMs < openUntil) return false;
      while (retries.length > 0 && retries[0]! <= nowMs - options.windowMs) retries.shift();
      if (retries.length >= options.maxRetries) {
        openUntil = nowMs + options.windowMs;
        retries.length = 0;
        return false;
      }
      retries.push(nowMs);
      return true;
    },
    get open() {
      return openUntil > 0;
    },
  };
}

export interface RunLimits {
  maxSteps: number;
  maxCreditsPerRun: number;
}

// A run stops when it takes too many steps or spends beyond its limit. Stopping is final for the run.
export function checkRunawayRun(state: { steps: number; creditsSpent: number }, limits: RunLimits): 'continue' | 'stop_steps' | 'stop_credits' {
  if (state.steps > limits.maxSteps) return 'stop_steps';
  if (state.creditsSpent > limits.maxCreditsPerRun) return 'stop_credits';
  return 'continue';
}

// Storage quota: a write that would take the organization past its quota is refused.
export function allowStorageWrite(input: { usedBytes: number; quotaBytes: number; writeBytes: number }): boolean {
  return input.usedBytes + input.writeBytes <= input.quotaBytes;
}

// Enterprise price guardrail: a negotiated price below the floor is flagged for approval, not applied silently.
export function checkPriceFloor(input: { priceCents: number; floorCents: number }): 'ok' | 'below_floor' {
  return input.priceCents >= input.floorCents ? 'ok' : 'below_floor';
}
