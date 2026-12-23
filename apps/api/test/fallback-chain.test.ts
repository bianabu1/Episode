import { describe, expect, it } from 'vitest';
import { ProviderError, type CapabilityClaim, type GenerationRequest } from '../src/providers/adapter-contract.ts';
import { createFakeProviderAdapter } from '../src/providers/fake-adapter.ts';
import {
  runWithFallback,
  type FallbackCandidate,
  type FallbackPolicy,
} from '../src/providers/fallback-chain.ts';

const request: GenerationRequest = { idempotencyKey: 'key-1', prompt: 'a cat on a roof' };
const VIDEO: CapabilityClaim[] = [{ name: 'video_generation', provenance: 'documented' }];
const policy: FallbackPolicy = {
  retry: { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
  maxTotalAttempts: 5,
  maxExtraCostUsdCents: 100,
};

function providerError(kind: ProviderError['kind'], retry: ProviderError['retry']): ProviderError {
  return new ProviderError({ kind, retry, message: kind });
}

function candidate(
  providerId: string,
  submit: FallbackCandidate['submit'],
  overrides: Partial<Pick<FallbackCandidate, 'lookup'>> & { capabilities?: CapabilityClaim[] } = {},
): FallbackCandidate {
  return {
    entry: { providerId, modelId: 'm', pricePerUnitUsdCents: 10, capabilities: overrides.capabilities ?? VIDEO, dataTermsVerified: true, status: 'active', regions: ['eu'] },
    submit,
    lookup: overrides.lookup ?? (async () => null),
  };
}

function run(chain: FallbackCandidate[], policyOverride: FallbackPolicy = policy) {
  return runWithFallback({
    taskType: 'video',
    request,
    requiredCapabilities: ['video_generation'],
    estimatedUnits: 1,
    chain,
    policies: new Map([['video', policyOverride]]),
    random: () => 0,
    sleep: async () => {},
  });
}

describe('runWithFallback', () => {
  it('falls back to the next provider when the primary is unavailable and records why', async () => {
    const primary = candidate('a', async () => {
      throw providerError('unavailable', 'retryable');
    });
    const secondary = candidate('b', async () => ({ jobId: 'b-1' }));

    const record = await run([primary, secondary]);

    expect(record.result).toEqual({ status: 'succeeded', jobId: 'b-1', providerId: 'b', modelId: 'm' });
    expect(record.originalProvider).toBe('a/m');
    expect(record.fallbackProvider).toBe('b/m');
    expect(record.finalProvider).toBe('b/m');
    expect(record.reason).toBe('unavailable');
    expect(record.extraCostUsdCents).toBe(10);
  });

  it('skips a disabled or off-region fallback provider, as routing does (RT-0022)', async () => {
    const submitted: string[] = [];
    const recording = (providerId: string): FallbackCandidate['submit'] => async () => {
      submitted.push(providerId);
      return { jobId: `${providerId}-1` };
    };
    const withEntry = (base: FallbackCandidate, entry: Partial<FallbackCandidate['entry']>): FallbackCandidate => ({
      ...base,
      entry: { ...base.entry, ...entry },
    });
    const primary = candidate('p', async () => {
      throw providerError('unavailable', 'retryable');
    });
    const disabled = withEntry(candidate('d', recording('d')), { status: 'disabled' });
    const offRegion = withEntry(candidate('r', recording('r')), { regions: ['us'] });
    const approved = candidate('b', recording('b'));

    const record = await runWithFallback({
      taskType: 'video',
      request,
      requiredCapabilities: ['video_generation'],
      estimatedUnits: 1,
      region: 'eu',
      chain: [primary, disabled, offRegion, approved],
      policies: new Map([['video', policy]]),
      random: () => 0,
      sleep: async () => {},
    });

    expect(submitted).toEqual(['b']);
    expect(record.skipped).toEqual([
      { modelKey: 'd/m', reason: 'status_not_active' },
      { modelKey: 'r/m', reason: 'region_not_allowed' },
    ]);
    expect(record.result).toMatchObject({ status: 'succeeded', providerId: 'b' });
  });

  it('never sends customer data to a fallback provider whose data terms are unverified', async () => {
    let unverifiedSubmits = 0;
    const primary = candidate('a', async () => {
      throw providerError('unavailable', 'retryable');
    });
    const unverified: FallbackCandidate = {
      ...candidate('b', async () => {
        unverifiedSubmits += 1;
        return { jobId: 'b-1' };
      }),
      entry: { providerId: 'b', modelId: 'm', pricePerUnitUsdCents: 10, capabilities: VIDEO, dataTermsVerified: false, status: 'active', regions: ['eu'] },
    };

    const record = await run([primary, unverified]);

    expect(unverifiedSubmits).toBe(0);
    expect(record.skipped).toEqual([{ modelKey: 'b/m', reason: 'data_terms_unverified' }]);
    expect(record.result).toEqual({ status: 'failed', stop: 'providers_exhausted' });
  });

  it('does not shop for another provider on content_rejected', async () => {
    let secondarySubmits = 0;
    const primary = candidate('a', async () => {
      throw providerError('content_rejected', 'terminal');
    });
    const secondary = candidate('b', async () => {
      secondarySubmits += 1;
      return { jobId: 'b-1' };
    });

    const record = await run([primary, secondary]);

    expect(record.result).toEqual({ status: 'failed', stop: 'non_fallback_error' });
    expect(secondarySubmits).toBe(0);
  });

  it('skips a provider that lacks a required capability and records the skip', async () => {
    const primary = candidate('a', async () => {
      throw providerError('unavailable', 'retryable');
    });
    const unverified = candidate('b', async () => ({ jobId: 'b-1' }), { capabilities: [] });
    const secondary = candidate('c', async () => ({ jobId: 'c-1' }));

    const record = await run([primary, unverified, secondary]);

    expect(record.skipped).toEqual([{ modelKey: 'b/m', reason: 'missing_capability' }]);
    expect(record.result).toMatchObject({ status: 'succeeded', jobId: 'c-1', providerId: 'c' });
  });

  it('reconciles a timeout by lookup and does not submit elsewhere when the job exists', async () => {
    let secondarySubmits = 0;
    const primary = candidate(
      'a',
      async () => {
        throw providerError('timeout', 'reconcile_first');
      },
      { lookup: async () => ({ jobId: 'a-7' }) },
    );
    const secondary = candidate('b', async () => {
      secondarySubmits += 1;
      return { jobId: 'b-1' };
    });

    const record = await run([primary, secondary]);

    expect(record.result).toMatchObject({ status: 'succeeded', jobId: 'a-7', providerId: 'a' });
    expect(record.fallbackProvider).toBeNull();
    expect(secondarySubmits).toBe(0);
  });

  it('never double-charges when a lost submit response is retried with the same key', async () => {
    const fake = createFakeProviderAdapter();
    let createdJobId: string | undefined;
    let lostResponse = true;
    let secondarySubmits = 0;
    const primary = candidate('a', async (req) => {
      const { jobId } = await fake.submit(req);
      createdJobId = jobId;
      if (lostResponse) {
        lostResponse = false;
        throw providerError('timeout', 'reconcile_first');
      }
      return { jobId };
    });
    const secondary = candidate('b', async () => {
      secondarySubmits += 1;
      return { jobId: 'b-1' };
    });

    const record = await run([primary, secondary], { ...policy, retry: { ...policy.retry, maxAttempts: 2 } });

    expect(record.result).toMatchObject({ status: 'succeeded', jobId: createdJobId, providerId: 'a' });
    expect(record.retryCount).toBe(1);
    expect(secondarySubmits).toBe(0);
  });

  it('stops before submitting to a fallback whose reserved cost would exceed the cap', async () => {
    let secondarySubmits = 0;
    const primary = candidate('a', async () => {
      throw providerError('unavailable', 'retryable');
    });
    const secondary = candidate('b', async () => {
      secondarySubmits += 1;
      return { jobId: 'b-1' };
    });

    const record = await run([primary, secondary], { ...policy, maxExtraCostUsdCents: 5 });

    expect(record.skipped).toEqual([{ modelKey: 'b/m', reason: 'over_budget' }]);
    expect(record.extraCostUsdCents).toBe(0);
    expect(record.result).toEqual({ status: 'failed', stop: 'providers_exhausted' });
    expect(secondarySubmits).toBe(0);
  });

  it('fails closed for a task type with no fallback policy', async () => {
    const primary = candidate('a', async () => ({ jobId: 'a-1' }));
    await expect(
      runWithFallback({
        taskType: 'unknown-task',
        request,
        requiredCapabilities: ['video_generation'],
        estimatedUnits: 1,
        chain: [primary],
        policies: new Map([['video', policy]]),
        random: () => 0,
        sleep: async () => {},
      }),
    ).rejects.toThrow('no fallback policy for task type: unknown-task');
  });
});
