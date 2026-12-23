import { createHmac, timingSafeEqual } from 'node:crypto';
import { JOB_STATES, canTransition, type JobState } from './job-lifecycle.ts';

// Signed provider webhooks (EP-0407). Signatures cover the timestamp and body, and
// a replayed event id produces no second state transition.

export const SIGNATURE_TOLERANCE_MS = 5 * 60_000;

export function signWebhook(secret: string, timestampMs: number, body: string): string {
  return createHmac('sha256', secret).update(`${timestampMs}.${body}`).digest('hex');
}

export type SignatureRejection = 'stale_timestamp' | 'bad_signature';

export function verifyWebhookSignature(input: {
  secret: string;
  body: string;
  timestampMs: number;
  signature: string;
  nowMs: number;
  toleranceMs?: number;
}): { ok: true } | { ok: false; reason: SignatureRejection } {
  const tolerance = input.toleranceMs ?? SIGNATURE_TOLERANCE_MS;
  if (!Number.isFinite(input.timestampMs) || Math.abs(input.nowMs - input.timestampMs) > tolerance) {
    return { ok: false, reason: 'stale_timestamp' };
  }
  if (!/^[0-9a-f]{64}$/i.test(input.signature)) {
    return { ok: false, reason: 'bad_signature' };
  }
  const expected = Buffer.from(signWebhook(input.secret, input.timestampMs, input.body), 'hex');
  const given = Buffer.from(input.signature, 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: 'bad_signature' };
  }
  return { ok: true };
}

export interface JobEvent {
  id: string;
  jobId: string;
  to: JobState;
}

export interface JobStateStore {
  get(jobId: string): JobState | undefined;
  set(jobId: string, state: JobState): void;
}

export type WebhookOutcome =
  | { status: 'applied'; from: JobState; to: JobState }
  | { status: 'duplicate' }
  | { status: 'rejected'; reason: SignatureRejection | 'invalid_event' | 'unknown_job' | 'illegal_transition' };

export function parseJobEvent(body: string): JobEvent | undefined {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null) return undefined;
  const { id, jobId, to } = value as Record<string, unknown>;
  if (typeof id !== 'string' || id.length === 0) return undefined;
  if (typeof jobId !== 'string' || jobId.length === 0) return undefined;
  if (typeof to !== 'string' || !(JOB_STATES as readonly string[]).includes(to)) return undefined;
  return { id, jobId, to: to as JobState };
}

// Claims an event id before it is applied. A claim must be atomic across instances, so the
// durable implementation is backed by a unique key (migration 0024).
export interface EventClaimStore {
  claim(eventId: string, jobId: string): Promise<boolean>;
  release(eventId: string, jobId: string): Promise<void>;
}

export function createInMemoryEventClaims(): EventClaimStore {
  const claims = new Map<string, string>();
  return {
    async claim(eventId, jobId) {
      if (claims.has(eventId)) return false;
      claims.set(eventId, jobId);
      return true;
    },
    async release(eventId, jobId) {
      if (claims.get(eventId) === jobId) claims.delete(eventId);
    },
  };
}

export function createWebhookReceiver(deps: {
  secret: string;
  store: JobStateStore;
  nowMs: () => number;
  toleranceMs?: number;
  claims?: EventClaimStore;
}) {
  const claims = deps.claims ?? createInMemoryEventClaims();

  return {
    async receive(input: { body: string; timestampMs: number; signature: string }): Promise<WebhookOutcome> {
      const verified = verifyWebhookSignature({
        secret: deps.secret,
        body: input.body,
        timestampMs: input.timestampMs,
        signature: input.signature,
        nowMs: deps.nowMs(),
        ...(deps.toleranceMs === undefined ? {} : { toleranceMs: deps.toleranceMs }),
      });
      if (!verified.ok) return { status: 'rejected', reason: verified.reason };

      const event = parseJobEvent(input.body);
      if (!event) return { status: 'rejected', reason: 'invalid_event' };
      if (!(await claims.claim(event.id, event.jobId))) return { status: 'duplicate' };

      const from = deps.store.get(event.jobId);
      if (from === undefined) {
        await claims.release(event.id, event.jobId);
        return { status: 'rejected', reason: 'unknown_job' };
      }
      if (!canTransition(from, event.to)) {
        await claims.release(event.id, event.jobId);
        return { status: 'rejected', reason: 'illegal_transition' };
      }

      deps.store.set(event.jobId, event.to);
      return { status: 'applied', from, to: event.to };
    },
  };
}
