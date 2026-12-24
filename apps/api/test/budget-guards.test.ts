import { describe, expect, it } from 'vitest';
import { type BatchItem, type Guard, dispatchBatch, evaluateGuards, percentile } from '../src/billing/budget-guards.ts';

// EP-0910 and EP-0415: a 100-video batch with insufficient credits never reaches a provider; an overrun pauses and asks;
// a series or episode limit stops dispatch before any provider call.

const videos = (count: number, credits: number): BatchItem[] => Array.from({ length: count }, (_, i) => ({ id: `video-${i + 1}`, forecastCredits: credits }));
const none = () => 0;

describe('budget guards and pre-run approval (EP-0910, EP-0415)', () => {
  it('stops a batch of 100 videos before any provider call when the credits cannot cover it', async () => {
    let calls = 0;
    const outcome = await dispatchBatch({
      items: videos(100, 10),
      availableCredits: 500,
      guards: [],
      spentFor: none,
      approved: true,
      invoke: async () => {
        calls += 1;
        return { actualCredits: 10 };
      },
    });
    expect(outcome).toEqual({ status: 'blocked', reason: 'batch needs 1000 credits but 500 are available', invoked: 0 });
    expect(calls).toBe(0);
  });

  it('pauses and asks when a batch overruns its forecast, rather than running on', async () => {
    let calls = 0;
    const guard: Guard = { scope: 'episode', key: 'ep-1', limitCredits: 200, mode: 'require_approval' };
    const outcome = await dispatchBatch({
      items: videos(10, 10),
      availableCredits: 10_000,
      guards: [guard],
      spentFor: none,
      approved: true,
      invoke: async () => {
        calls += 1;
        return { actualCredits: 25 };
      },
    });
    expect(outcome).toMatchObject({ status: 'paused_for_approval', breached: [guard] });
    expect(calls).toBeLessThan(10);
  });

  it('stops dispatch before any provider call when a series or episode limit already covers the batch', async () => {
    let calls = 0;
    const outcome = await dispatchBatch({
      items: videos(5, 10),
      availableCredits: 10_000,
      guards: [{ scope: 'series', key: 's-1', limitCredits: 40, mode: 'block' }],
      spentFor: none,
      approved: false,
      invoke: async () => {
        calls += 1;
        return { actualCredits: 10 };
      },
    });
    expect(outcome).toEqual({ status: 'blocked', reason: 'a spending guard blocks this batch', invoked: 0 });
    expect(calls).toBe(0);
  });

  it('waits for approval when a guard requires it, and runs once approved', async () => {
    const guard: Guard = { scope: 'job', key: 'j-1', limitCredits: 20, mode: 'require_approval' };
    const run = (approved: boolean) =>
      dispatchBatch({ items: videos(3, 10), availableCredits: 1000, guards: [guard], spentFor: none, approved, invoke: async () => ({ actualCredits: 10 }) });
    expect(await run(false)).toMatchObject({ status: 'awaiting_approval', invoked: 0 });
    expect(await run(true)).toMatchObject({ status: 'paused_for_approval' });
  });

  it('completes a batch that stays within its guards, and reports a warn-level breach without stopping', async () => {
    const outcome = await dispatchBatch({
      items: videos(3, 10),
      availableCredits: 1000,
      guards: [{ scope: 'day', key: '2026-06-01', limitCredits: 25, mode: 'warn' }],
      spentFor: none,
      approved: false,
      invoke: async () => ({ actualCredits: 10 }),
    });
    expect(outcome).toMatchObject({ status: 'completed', invoked: 3 });
  });

  it('chooses the most severe verdict among breached guards', () => {
    const guards: Guard[] = [
      { scope: 'tenant', key: 't', limitCredits: 10, mode: 'warn' },
      { scope: 'platform', key: 'p', limitCredits: 10, mode: 'block' },
    ];
    expect(evaluateGuards(guards, none, 50).verdict).toBe('block');
  });

  it('reserves at a chosen percentile of observed costs', () => {
    expect(percentile([10, 20, 30, 40, 100], 0.8)).toBe(40);
    expect(percentile([10, 20, 30, 40, 100], 1)).toBe(100);
  });
});
