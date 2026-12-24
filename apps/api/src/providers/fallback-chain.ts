import {
  type AdapterError,
  type ErrorKind,
  type GenerationRequest,
  ProviderError,
} from './adapter-contract.ts';
import { decideRetry, type RetryPolicy } from './job-lifecycle.ts';
import { dataTermsReason, missingRequirement, modelKey, regionReason, statusReason, type ModelEntry, type RejectReason } from './routing.ts';

// Fallback chain (EP-0414). Moves a generation to the next provider only when the current one
// definitely did not create a job. Any outcome that might have created one is reconciled by key
// before anything else, so a fallback never produces a second charge for the same request.

export interface FallbackCandidate {
  entry: Pick<ModelEntry, 'providerId' | 'modelId' | 'pricePerUnitUsdCents' | 'capabilities' | 'dataTermsVerified' | 'status' | 'regions'>;
  submit(request: GenerationRequest): Promise<{ jobId: string }>;
  // Finds a job already created under this request's idempotency key, or null if none exists.
  lookup(request: GenerationRequest): Promise<{ jobId: string } | null>;
}

export interface FallbackPolicy {
  retry: RetryPolicy;
  maxTotalAttempts: number;
  maxExtraCostUsdCents: number; // cap on cost reserved for submissions to providers other than the original
}

// Only submit-time rejections fall back. Timeouts go through reconciliation first.
// Other kinds (invalid_request, auth, content_rejected, unknown) stop the chain.
const FALLBACK_TRIGGERS: ReadonlySet<ErrorKind> = new Set(['unavailable', 'rate_limited']);

export type FailureStop =
  | 'no_eligible_provider'
  | 'providers_exhausted'
  | 'attempts_exhausted'
  | 'non_fallback_error'
  | 'outcome_unknown'
  | 'preflight_refused';

export type FallbackOutcome =
  | { status: 'succeeded'; jobId: string; providerId: string; modelId: string }
  | { status: 'failed'; stop: FailureStop };

export interface SkippedProvider {
  modelKey: string;
  reason: RejectReason;
}

export interface FallbackRecord {
  originalProvider: string;
  finalProvider: string | null;
  fallbackProvider: string | null; // last fallback provider entered, or null if none
  fallbackCount: number; // number of providers entered after the original
  reason: ErrorKind | null; // error kind that triggered the most recent fallback
  retryCount: number;
  extraCostUsdCents: number;
  skipped: SkippedProvider[];
  result: FallbackOutcome;
}

export interface FallbackInput {
  taskType: string;
  request: GenerationRequest;
  requiredCapabilities: string[];
  estimatedUnits: number;
  region?: string; // as in routing: a named region is a hard filter, and models without it are excluded
  customerData?: boolean; // defaults to true, as in routing: unverified providers never receive customer data
  chain: FallbackCandidate[]; // ordered, primary first
  policies: ReadonlyMap<string, FallbackPolicy>;
  random: () => number;
  sleep: (ms: number) => Promise<void>;
  // Runs before any provider is called. Returns a refusal reason to stop the chain, or null to proceed.
  preflight?: (request: GenerationRequest) => Promise<string | null>;
}

type ProviderStep =
  | { done: 'succeeded'; jobId: string }
  | { done: 'next'; trigger: ErrorKind }
  | { done: 'stop'; stop: FailureStop };

function resolvePolicy(policies: ReadonlyMap<string, FallbackPolicy>, taskType: string): FallbackPolicy {
  const policy = policies.get(taskType);
  // Unknown task types fail closed rather than falling back to a default policy.
  if (!policy) throw new Error(`no fallback policy for task type: ${taskType}`);
  if (!Number.isInteger(policy.maxTotalAttempts) || policy.maxTotalAttempts < 1) {
    throw new RangeError('maxTotalAttempts must be a positive integer');
  }
  if (!Number.isFinite(policy.maxExtraCostUsdCents) || policy.maxExtraCostUsdCents < 0) {
    throw new RangeError('maxExtraCostUsdCents must be a finite number >= 0');
  }
  return policy;
}

// A ProviderError already carries the adapter's classification. Anything else is treated as an
// unknown outcome, which is reconciled before any retry.
function toAdapterError(cause: unknown): AdapterError {
  if (cause instanceof ProviderError) return cause;
  return { kind: 'unknown', retry: 'reconcile_first', message: 'non-provider error during submit' };
}

export async function runWithFallback(input: FallbackInput): Promise<FallbackRecord> {
  const [primary] = input.chain;
  if (!primary) throw new Error('fallback chain must not be empty');
  if (!Number.isFinite(input.estimatedUnits) || input.estimatedUnits < 0) {
    throw new RangeError('estimatedUnits must be a finite number >= 0');
  }
  const policy = resolvePolicy(input.policies, input.taskType);
  const originalKey = modelKey(primary.entry);

  let totalAttempts = 0;
  let retryCount = 0;
  let extraCostUsdCents = 0;
  let finalProvider: string | null = null;
  let fallbackProvider: string | null = null;
  let fallbackCount = 0;
  let reason: ErrorKind | null = null;
  let attempted = false;
  const skipped: SkippedProvider[] = [];

  const finish = (result: FallbackOutcome): FallbackRecord => ({
    originalProvider: originalKey,
    finalProvider,
    fallbackProvider,
    fallbackCount,
    reason,
    retryCount,
    extraCostUsdCents,
    skipped,
    result,
  });

  const succeeded = (candidate: FallbackCandidate, jobId: string): FallbackRecord =>
    finish({ status: 'succeeded', jobId, providerId: candidate.entry.providerId, modelId: candidate.entry.modelId });

  // Retries one provider until it succeeds, gives up with a fallback trigger, or hits a stop.
  const runProvider = async (candidate: FallbackCandidate): Promise<ProviderStep> => {
    let attempt = 1;
    for (;;) {
      if (totalAttempts >= policy.maxTotalAttempts) return { done: 'stop', stop: 'attempts_exhausted' };
      totalAttempts += 1;
      let error: AdapterError;
      try {
        const { jobId } = await candidate.submit(input.request);
        return { done: 'succeeded', jobId };
      } catch (cause) {
        error = toAdapterError(cause);
      }

      // A timeout means the job may exist. Look it up before any other decision.
      if (error.retry === 'reconcile_first' || error.kind === 'timeout') {
        let found: { jobId: string } | null;
        try {
          found = await candidate.lookup(input.request);
        } catch {
          return { done: 'stop', stop: 'outcome_unknown' };
        }
        if (found) return { done: 'succeeded', jobId: found.jobId };
        // Resubmitting with the same key is safe: the provider returns the existing job if one was created.
        const decision = decideRetry(attempt, error, policy.retry, input.random);
        if (decision.action !== 'reconcile_then_retry') return { done: 'stop', stop: 'outcome_unknown' };
        retryCount += 1;
        attempt += 1;
        continue;
      }

      const decision = decideRetry(attempt, error, policy.retry, input.random);
      if (decision.action === 'retry') {
        retryCount += 1;
        attempt += 1;
        await input.sleep(decision.delayMs);
        continue;
      }
      if (decision.action === 'reconcile_then_retry') return { done: 'stop', stop: 'outcome_unknown' };
      if (FALLBACK_TRIGGERS.has(error.kind)) return { done: 'next', trigger: error.kind };
      return { done: 'stop', stop: 'non_fallback_error' };
    }
  };

  if (input.preflight) {
    const refusal = await input.preflight(input.request);
    if (refusal !== null) return finish({ status: 'failed', stop: 'preflight_refused' });
  }

  for (const candidate of input.chain) {
    const key = modelKey(candidate.entry);
    const isFallback = key !== originalKey;

    const status = statusReason(candidate.entry);
    if (status) {
      skipped.push({ modelKey: key, reason: status });
      continue;
    }
    const region = regionReason(candidate.entry, input.region);
    if (region) {
      skipped.push({ modelKey: key, reason: region });
      continue;
    }
    const missing = missingRequirement(candidate.entry, input.requiredCapabilities);
    if (missing) {
      skipped.push({ modelKey: key, reason: missing });
      continue;
    }
    const dataReason = dataTermsReason(candidate.entry, input.customerData);
    if (dataReason) {
      skipped.push({ modelKey: key, reason: dataReason });
      continue;
    }

    // Cost is reserved once per provider before its first submit. Idempotent retries on the same
    // key do not add a charge, so one reservation per provider is the right unit.
    const cost = candidate.entry.pricePerUnitUsdCents * input.estimatedUnits;
    if (isFallback) {
      if (extraCostUsdCents + cost > policy.maxExtraCostUsdCents) {
        skipped.push({ modelKey: key, reason: 'over_budget' });
        continue;
      }
      extraCostUsdCents += cost;
      fallbackProvider = key;
      fallbackCount += 1;
    }

    finalProvider = key;
    attempted = true;
    const step = await runProvider(candidate);
    if (step.done === 'succeeded') return succeeded(candidate, step.jobId);
    if (step.done === 'stop') return finish({ status: 'failed', stop: step.stop });
    reason = step.trigger;
  }

  const stop: FailureStop = attempted ? 'providers_exhausted' : 'no_eligible_provider';
  return finish({ status: 'failed', stop });
}
