import { describe, expect, it } from 'vitest';
import { percentileOf, runLoad } from '../src/performance/load.ts';
import { evaluateBudgets } from '../src/performance/budgets.ts';

// EP-1204: the harness counts failures, reports percentiles, and its result feeds the performance budgets (EP-1304). These tests use
// a deterministic clock and a fake operation, so they prove the harness, not a product target.

describe('load and resilience harness (EP-1204)', () => {
  it('reports percentiles and failures from a deterministic run', async () => {
    let ticks = 0;
    const now = () => ticks;
    const report = await runLoad({
      total: 20,
      concurrency: 4,
      now,
      operation: async (index) => {
        ticks += index % 10 === 0 ? 50 : 10;
        if (index === 7) throw new Error('injected failure');
      },
    });
    expect(report.completed + report.failed).toBe(20);
    expect(report.failed).toBe(1);
    expect(report.errorRate).toBeCloseTo(0.05, 10);
    expect(report.p95Ms).toBeGreaterThanOrEqual(report.p50Ms);
  });

  it('refuses a run with no requests or no concurrency', async () => {
    await expect(runLoad({ total: 0, concurrency: 1, now: () => 0, operation: async () => {} })).rejects.toThrow(/total/);
    await expect(runLoad({ total: 1, concurrency: 0, now: () => 0, operation: async () => {} })).rejects.toThrow(/concurrency/);
  });

  it('feeds its p95 into the performance budgets, so a slow run fails its budget', async () => {
    let ticks = 0;
    const report = await runLoad({
      total: 10,
      concurrency: 1,
      now: () => ticks,
      operation: async () => {
        ticks += 400;
      },
    });
    const results = evaluateBudgets([{ name: 'p95_render_ms', limit: 300, unit: 'ms', direction: 'max' }], { p95_render_ms: report.p95Ms });
    expect(results[0]).toMatchObject({ passed: false, measured: 400 });
  });

  it('takes a percentile from sorted samples', () => {
    expect(percentileOf([10, 20, 30, 40], 0.5)).toBe(20);
    expect(percentileOf([10, 20, 30, 40], 0.95)).toBe(40);
  });
});
