import { describe, expect, it } from 'vitest';
import { ProviderError, type ProviderAdapter } from '../src/providers/adapter-contract.ts';
import { createFakeProviderAdapter } from '../src/providers/fake-adapter.ts';

// Shared contract: every ProviderAdapter implementation must pass these cases.
export function runProviderAdapterContract(name: string, create: () => ProviderAdapter): void {
  describe(`${name} adapter contract`, () => {
    const request = { idempotencyKey: 'idem-1', prompt: 'a red fox' };

    it('rejects an empty prompt before any submit', () => {
      const error = create().validate({ ...request, prompt: '   ' });
      expect(error?.kind).toBe('invalid_request');
      expect(error?.retry).toBe('terminal');
    });

    it('accepts a valid request', () => {
      expect(create().validate(request)).toBeNull();
    });

    it('moves a submitted job from running to succeeded and returns output', async () => {
      const adapter = create();
      const { jobId } = await adapter.submit(request);
      const first = await adapter.status(jobId);
      const second = await adapter.status(jobId);
      expect(first.state).toBe('running');
      expect(second.state).toBe('succeeded');
      const output = await adapter.result(jobId);
      expect(output.length).toBeGreaterThan(0);
    });

    it('cancels a job that has not finished and reports already_finished after it has', async () => {
      const adapter = create();
      const { jobId } = await adapter.submit(request);
      expect(await adapter.cancel(jobId)).toBe('cancelled');
      expect((await adapter.status(jobId)).state).toBe('cancelled');

      const done = await adapter.submit({ ...request, idempotencyKey: 'idem-2' });
      await adapter.status(done.jobId);
      await adapter.status(done.jobId);
      expect(await adapter.cancel(done.jobId)).toBe('already_finished');
    });

    it('reports usage and a non-negative cost estimate', async () => {
      const adapter = create();
      const { jobId } = await adapter.submit(request);
      const usage = await adapter.usage(jobId);
      expect(usage.costUsdCents).toBeGreaterThanOrEqual(0);
      const estimate = adapter.estimateCost(request);
      expect(estimate.maxUsdCents).toBeGreaterThanOrEqual(estimate.minUsdCents);
    });

    it('maps timeouts to reconcile_first and rate limits to retry_after', () => {
      const adapter = create();
      expect(adapter.mapError({ status: 408 }).retry).toBe('reconcile_first');
      const limited = adapter.mapError({ status: 429 });
      expect(limited.retry).toBe('retry_after');
      expect(limited.retryAfterMs).toBeGreaterThan(0);
    });

    it('returns the same jobId for a repeated idempotencyKey', async () => {
      const adapter = create();
      const first = await adapter.submit(request);
      const retry = await adapter.submit(request);
      expect(retry.jobId).toBe(first.jobId);
    });

    it('never marks an unknown error as plainly retryable', () => {
      expect(create().mapError(new Error('boom')).retry).toBe('reconcile_first');
    });
  });
}

runProviderAdapterContract('fake', () => createFakeProviderAdapter());

describe('fake adapter test-double labeling', () => {
  it('flags its identity and capabilities as test doubles', () => {
    const adapter = createFakeProviderAdapter();
    expect(adapter.identity.testDouble).toBe(true);
    expect(adapter.capabilities().every((c) => c.provenance === 'test_double')).toBe(true);
  });

  it('throws a terminal ProviderError for an unknown job id', async () => {
    const adapter = createFakeProviderAdapter();
    await expect(adapter.status('missing')).rejects.toBeInstanceOf(ProviderError);
  });
});
