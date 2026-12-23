import { ProviderError, type AdapterError, type CancelOutcome, type CapabilityClaim, type CostEstimate, type GenerationRequest, type JobStatus, type ProviderAdapter, type UsageReport } from './adapter-contract.ts';

// Anthropic Messages adapter (EP-0408 harness). The API answers synchronously, so submit makes the
// call and stores the result under the idempotency key. A repeated submit with the same key returns
// the stored job and makes no new call, so a retry never creates a second charge.
//
// The API key is read from the environment by the caller, never from source. No real call has been
// verified yet: EP-0408 stays open until a live run succeeds (see the live test, which is skipped
// without a key).

export const ANTHROPIC_MESSAGES_URL = 'https://api.anthropic.com/v1/messages';
export const ANTHROPIC_VERSION = '2023-06-01';
const DEFAULT_TIMEOUT_MS = 60_000;

export interface AnthropicAdapterOptions {
  apiKey: string;
  model: string;
  maxTokens: number;
  priceCentsPerOutputToken: number; // from the registry price version; never hard-coded here
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface StoredJob {
  jobId: string;
  text: string;
  outputTokens: number;
}

export function createAnthropicAdapter(options: AnthropicAdapterOptions): ProviderAdapter {
  if (!options.apiKey) throw new Error('an Anthropic API key is required');
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const byKey = new Map<string, StoredJob>();
  const byJob = new Map<string, StoredJob>();

  const identity = { providerId: 'anthropic', modelId: options.model, testDouble: false };
  const capabilities: CapabilityClaim[] = [{ name: 'text_generation', provenance: 'documented' }];

  const adapter: ProviderAdapter = {
    identity,
    capabilities: () => capabilities,
    validate(request: GenerationRequest): AdapterError | null {
      if (request.prompt.trim() === '') return { kind: 'invalid_request', retry: 'terminal', message: 'prompt is empty' };
      return null;
    },
    async submit(request: GenerationRequest) {
      const existing = byKey.get(request.idempotencyKey);
      if (existing) return { jobId: existing.jobId };

      let response: Response;
      try {
        response = await fetchImpl(ANTHROPIC_MESSAGES_URL, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': options.apiKey,
            'anthropic-version': ANTHROPIC_VERSION,
          },
          body: JSON.stringify({
            model: options.model,
            max_tokens: options.maxTokens,
            messages: [{ role: 'user', content: request.prompt }],
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (cause) {
        // A timeout or network failure after the request was sent may still have created a job.
        const aborted = cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
        throw new ProviderError(
          aborted
            ? { kind: 'timeout', retry: 'reconcile_first', message: 'Anthropic request timed out' }
            : { kind: 'unknown', retry: 'reconcile_first', message: 'Anthropic request failed without a response' },
        );
      }

      if (!response.ok) throw new ProviderError(mapHttpError(response));

      const body = (await response.json()) as {
        id?: unknown;
        content?: Array<{ type?: unknown; text?: unknown }>;
        usage?: { output_tokens?: unknown };
      };
      const text = (body.content ?? [])
        .filter((block) => block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text as string)
        .join('');
      const outputTokens = typeof body.usage?.output_tokens === 'number' ? body.usage.output_tokens : 0;
      if (typeof body.id !== 'string' || body.id === '') {
        throw new ProviderError({ kind: 'unknown', retry: 'reconcile_first', message: 'Anthropic response has no message id' });
      }

      const job: StoredJob = { jobId: body.id, text, outputTokens };
      byKey.set(request.idempotencyKey, job);
      byJob.set(job.jobId, job);
      return { jobId: job.jobId };
    },
    async status(jobId: string): Promise<JobStatus> {
      return byJob.has(jobId) ? { state: 'succeeded' } : { state: 'failed', error: { kind: 'invalid_request', retry: 'terminal', message: 'unknown job' } };
    },
    async result(jobId: string): Promise<Buffer> {
      const job = byJob.get(jobId);
      if (!job) throw new ProviderError({ kind: 'invalid_request', retry: 'terminal', message: 'unknown job' });
      return Buffer.from(job.text, 'utf8');
    },
    async cancel(): Promise<CancelOutcome> {
      return 'not_supported';
    },
    async usage(jobId: string): Promise<UsageReport> {
      const job = byJob.get(jobId);
      if (!job) throw new ProviderError({ kind: 'invalid_request', retry: 'terminal', message: 'unknown job' });
      return {
        units: job.outputTokens,
        unitKind: 'output_token',
        costUsdCents: Math.ceil(job.outputTokens * options.priceCentsPerOutputToken),
      };
    },
    // The output length is unknown before the call, so the upper bound is the configured token limit.
    estimateCost(): CostEstimate {
      return { minUsdCents: 0, maxUsdCents: Math.ceil(options.maxTokens * options.priceCentsPerOutputToken) };
    },
    mapError(cause: unknown): AdapterError {
      if (cause instanceof ProviderError) return cause;
      return { kind: 'unknown', retry: 'reconcile_first', message: 'unexpected error from the Anthropic adapter' };
    },
  };
  return adapter;
}

function mapHttpError(response: Response): AdapterError {
  const status = response.status;
  if (status === 401 || status === 403) return { kind: 'auth', retry: 'terminal', message: `Anthropic rejected the key (${status})` };
  if (status === 400 || status === 404 || status === 422) {
    return { kind: 'invalid_request', retry: 'terminal', message: `Anthropic rejected the request (${status})` };
  }
  if (status === 429) {
    const seconds = Number(response.headers.get('retry-after'));
    return {
      kind: 'rate_limited',
      retry: 'retry_after',
      retryAfterMs: Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 1000,
      message: 'Anthropic rate limit reached',
    };
  }
  if (status >= 500) return { kind: 'unavailable', retry: 'retryable', message: `Anthropic unavailable (${status})` };
  return { kind: 'unknown', retry: 'reconcile_first', message: `unexpected Anthropic status ${status}` };
}
