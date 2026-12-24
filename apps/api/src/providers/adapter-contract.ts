// Provider adapter port (EP-0401). Every generation provider sits behind this contract so
// routing, cost, and retry logic never depend on a vendor SDK. Capabilities carry provenance:
// a mandatory requirement only matches `documented` or `benchmarked` capabilities.

export const ERROR_KINDS = [
  'invalid_request',
  'auth',
  'rate_limited',
  'timeout',
  'unavailable',
  'content_rejected',
  'unknown',
] as const;
export type ErrorKind = (typeof ERROR_KINDS)[number];

// `reconcile_first` means the outcome is unknown (for example a timeout after submit), so the
// job must be looked up before any retry to avoid double-charging or duplicate output.
export type RetryClass = 'retryable' | 'retry_after' | 'terminal' | 'reconcile_first';

export interface AdapterError {
  kind: ErrorKind;
  retry: RetryClass;
  retryAfterMs?: number;
  message: string;
}

export class ProviderError extends Error {
  readonly kind: ErrorKind;
  readonly retry: RetryClass;
  readonly retryAfterMs?: number;

  constructor(error: AdapterError) {
    super(error.message);
    this.name = 'ProviderError';
    this.kind = error.kind;
    this.retry = error.retry;
    this.retryAfterMs = error.retryAfterMs;
  }
}

export type CapabilityProvenance = 'documented' | 'benchmarked' | 'test_double';

export interface CapabilityClaim {
  name: string;
  provenance: CapabilityProvenance;
}

export interface ProviderIdentity {
  providerId: string;
  modelId: string;
  testDouble: boolean;
}

export interface GenerationRequest {
  idempotencyKey: string;
  prompt: string;
  durationSeconds?: number;
  maxCostUsdCents?: number;
  // Set when the generation depicts a person or a voice. Generation is refused without an active consent (EP-0612).
  likeness?: { subjectId: string; kind: 'likeness' | 'voice'; scope: string };
}

export type JobStatus =
  | { state: 'queued' }
  | { state: 'running' }
  | { state: 'succeeded' }
  | { state: 'failed'; error: AdapterError }
  | { state: 'cancelled' };

export type CancelOutcome = 'cancelled' | 'already_finished' | 'not_supported';

export interface UsageReport {
  units: number;
  unitKind: string;
  costUsdCents: number;
}

export interface CostEstimate {
  minUsdCents: number;
  maxUsdCents: number;
}

export interface ProviderAdapter {
  readonly identity: ProviderIdentity;
  capabilities(): CapabilityClaim[];
  validate(request: GenerationRequest): AdapterError | null;
  // Same idempotencyKey must return the same jobId, so a retry never creates a second job or charge.
  submit(request: GenerationRequest): Promise<{ jobId: string }>;
  status(jobId: string): Promise<JobStatus>;
  result(jobId: string): Promise<Buffer>;
  cancel(jobId: string): Promise<CancelOutcome>;
  usage(jobId: string): Promise<UsageReport>;
  estimateCost(request: GenerationRequest): CostEstimate;
  mapError(cause: unknown): AdapterError;
}
