import {
  type AdapterError,
  type CancelOutcome,
  type CapabilityClaim,
  type CostEstimate,
  type GenerationRequest,
  type JobStatus,
  type ProviderAdapter,
  type UsageReport,
  ProviderError,
} from './adapter-contract.ts';

// Deterministic in-memory adapter for tests and local runs. It is a test double, never a
// production provider: its capabilities are labeled `test_double` and identity is flagged.

export interface FakeAdapterOptions {
  pollsUntilDone?: number;
  costPerJobUsdCents?: number;
}

interface FakeJob {
  polls: number;
  cancelled: boolean;
  request: GenerationRequest;
}

const RETRY_AFTER_HEADER_MS = 1000;

export function createFakeProviderAdapter(options: FakeAdapterOptions = {}): ProviderAdapter {
  const pollsUntilDone = options.pollsUntilDone ?? 2;
  const costPerJob = options.costPerJobUsdCents ?? 10;
  const jobs = new Map<string, FakeJob>();
  const jobIdByKey = new Map<string, string>();
  let sequence = 0;

  const requireJob = (jobId: string): FakeJob => {
    const job = jobs.get(jobId);
    if (!job) {
      throw new ProviderError({ kind: 'invalid_request', retry: 'terminal', message: 'unknown job' });
    }
    return job;
  };

  return {
    identity: { providerId: 'fake', modelId: 'fake-v1', testDouble: true },

    capabilities(): CapabilityClaim[] {
      return [{ name: 'text_to_video', provenance: 'test_double' }];
    },

    validate(request: GenerationRequest): AdapterError | null {
      if (request.prompt.trim().length === 0) {
        return { kind: 'invalid_request', retry: 'terminal', message: 'prompt is empty' };
      }
      return null;
    },

    async submit(request: GenerationRequest) {
      const existing = jobIdByKey.get(request.idempotencyKey);
      if (existing) return { jobId: existing };
      sequence += 1;
      const jobId = `fake-job-${sequence}`;
      jobs.set(jobId, { polls: 0, cancelled: false, request });
      jobIdByKey.set(request.idempotencyKey, jobId);
      return { jobId };
    },

    async status(jobId: string): Promise<JobStatus> {
      const job = requireJob(jobId);
      if (job.cancelled) return { state: 'cancelled' };
      job.polls += 1;
      if (job.polls < pollsUntilDone) return { state: 'running' };
      return { state: 'succeeded' };
    },

    async result(jobId: string): Promise<Buffer> {
      const job = requireJob(jobId);
      return Buffer.from(`fake-output:${job.request.idempotencyKey}`);
    },

    async cancel(jobId: string): Promise<CancelOutcome> {
      const job = requireJob(jobId);
      if (job.polls >= pollsUntilDone) return 'already_finished';
      job.cancelled = true;
      return 'cancelled';
    },

    async usage(jobId: string): Promise<UsageReport> {
      requireJob(jobId);
      return { units: 1, unitKind: 'job', costUsdCents: costPerJob };
    },

    estimateCost(): CostEstimate {
      return { minUsdCents: costPerJob, maxUsdCents: costPerJob };
    },

    mapError(cause: unknown): AdapterError {
      const status = (cause as { status?: number } | null)?.status;
      switch (status) {
        case 400:
          return { kind: 'invalid_request', retry: 'terminal', message: 'bad request' };
        case 408:
          return { kind: 'timeout', retry: 'reconcile_first', message: 'timed out' };
        case 429:
          return {
            kind: 'rate_limited',
            retry: 'retry_after',
            retryAfterMs: RETRY_AFTER_HEADER_MS,
            message: 'rate limited',
          };
        case 503:
          return { kind: 'unavailable', retry: 'retryable', message: 'unavailable' };
        default:
          return { kind: 'unknown', retry: 'reconcile_first', message: 'unknown provider error' };
      }
    },
  };
}
