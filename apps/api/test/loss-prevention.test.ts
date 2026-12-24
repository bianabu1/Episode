import { describe, expect, it } from 'vitest';
import { allowStorageWrite, checkPriceFloor, checkRunawayRun, createRetryBreaker } from '../src/billing/loss-prevention.ts';

// EP-0913: each control fires in a seeded test.

describe('loss-prevention controls (EP-0913)', () => {
  it('trips the retry breaker in a retry storm, and keeps it open until the window passes', () => {
    const breaker = createRetryBreaker({ maxRetries: 3, windowMs: 60_000 });
    expect([0, 1000, 2000].map((t) => breaker.allow(t))).toEqual([true, true, true]);
    expect(breaker.allow(3000)).toBe(false);
    expect(breaker.open).toBe(true);
    expect(breaker.allow(30_000)).toBe(false);
    expect(breaker.allow(63_000)).toBe(true);
  });

  it('stops a runaway run on steps or on credits, and lets a healthy run continue', () => {
    const limits = { maxSteps: 50, maxCreditsPerRun: 500 };
    expect(checkRunawayRun({ steps: 51, creditsSpent: 10 }, limits)).toBe('stop_steps');
    expect(checkRunawayRun({ steps: 5, creditsSpent: 501 }, limits)).toBe('stop_credits');
    expect(checkRunawayRun({ steps: 5, creditsSpent: 10 }, limits)).toBe('continue');
  });

  it('refuses a storage write that would exceed the quota, and allows one that fits exactly', () => {
    expect(allowStorageWrite({ usedBytes: 900, quotaBytes: 1000, writeBytes: 200 })).toBe(false);
    expect(allowStorageWrite({ usedBytes: 900, quotaBytes: 1000, writeBytes: 100 })).toBe(true);
  });

  it('flags an enterprise price below the agreed floor for approval', () => {
    expect(checkPriceFloor({ priceCents: 4900, floorCents: 5000 })).toBe('below_floor');
    expect(checkPriceFloor({ priceCents: 5000, floorCents: 5000 })).toBe('ok');
  });
});
