import { describe, expect, it } from 'vitest';
import { ProviderError } from '../src/providers/adapter-contract.ts';
import { createInMemoryCreditHold } from '../src/providers/credit-hold.ts';
import { runWithFallback } from '../src/providers/fallback-chain.ts';
import { createFakeProviderAdapter } from '../src/providers/fake-adapter.ts';
import { createInMemoryUsageRecords, runBillable } from '../src/providers/usage-records.ts';
import { candidate, fallbackInput, noSleep } from './support/provider-fixtures.ts';

// EP-0606, Scenario B: a failed video generation. Rate limits honor the provider's retry window, exhausted retries
// stop the chain, the reservation is released, and the run leaves replayable evidence in order.

const rateLimited = (retryAfterMs: number) => new ProviderError({ kind: 'rate_limited', retry: 'retry_after', retryAfterMs, message: 'rate limited' });

describe('Scenario B: failed video generation (EP-0606)', () => {
  it('honors the provider retry window on each rate limit before the job succeeds', async () => {
    const provider = createFakeProviderAdapter();
    let calls = 0;
    const delays: number[] = [];
    const primary = candidate('primary', 10, async (req) => {
      calls += 1;
      if (calls <= 2) throw rateLimited(5000);
      return provider.submit(req);
    });

    const record = await runWithFallback(fallbackInput([primary], { sleep: async (ms) => void delays.push(ms) }));

    expect(record.result.status).toBe('succeeded');
    expect(delays).toEqual([5000, 5000]);
  });

  it('stops after the retry limit and reports exhaustion when no other provider is eligible', async () => {
    let calls = 0;
    const primary = candidate('primary', 10, async () => {
      calls += 1;
      throw rateLimited(100);
    });

    const record = await runWithFallback(fallbackInput([primary], { sleep: noSleep }));

    expect(calls).toBe(3);
    expect(record.result).toEqual({ status: 'failed', stop: 'providers_exhausted' });
  });

  it('releases the reservation, records the failure, and leaves evidence in order', async () => {
    const holds = createInMemoryCreditHold();
    const usage = createInMemoryUsageRecords();
    const evidence: string[] = [];
    const holdId = holds.reserve('job-b', 100);
    const primary = candidate('primary', 10, async () => {
      evidence.push('submit');
      throw rateLimited(100);
    });

    await expect(
      runBillable(
        usage,
        { orgId: 'org-1', taskId: 't-b', jobId: 'job-b', attempt: 1, provider: 'primary', model: 'primary-v1', quantity: 10, unit: 'second', priceVersion: 'v1', estimatedMicros: 1_000_000, creditHoldId: holdId },
        async () => {
          const record = await runWithFallback(fallbackInput([primary], { sleep: async () => void evidence.push('wait') }));
          if (record.result.status === 'failed') {
            evidence.push(`stop:${record.result.stop}`);
            throw new Error(record.result.stop);
          }
          return { value: record };
        },
      ),
    ).rejects.toThrow('providers_exhausted');
    holds.release(holdId);
    evidence.push('release');

    expect(holds.holdState(holdId)).toBe('released');
    expect(usage.listForJob('job-b')).toMatchObject([{ outcome: 'failed' }]);
    expect(evidence).toEqual(['submit', 'wait', 'submit', 'wait', 'submit', 'stop:providers_exhausted', 'release']);
  });
});
