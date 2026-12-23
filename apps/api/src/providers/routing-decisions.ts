import type { SqlClient } from '@episode/db';
import type { FallbackRecord } from './fallback-chain.ts';
import { modelKey, type RoutingDecision } from './routing.ts';

// Stored form of one routing and fallback decision (migration 0025). Every provider call is
// traceable to the policy version that chose it, the candidates that were rejected and why, and
// any fallback that followed.

export type RoutingOutcome = 'selected' | 'no_eligible_provider' | 'succeeded' | 'failed';

export interface RoutingRecord {
  policyVersion: string;
  outcome: RoutingOutcome;
  selectedModel: string | null;
  finalModel: string | null;
  fallbackCount: number;
  stop: string | null;
  detail: Record<string, unknown>;
}

export function toRoutingRecord(routing: RoutingDecision, fallback?: FallbackRecord): RoutingRecord {
  if (!routing.policyVersion) throw new Error('routing decision has no policy version');

  const detail: Record<string, unknown> = { reason: routing.reason, candidates: routing.candidates };
  if (fallback) {
    detail.fallback = {
      originalProvider: fallback.originalProvider,
      fallbackProvider: fallback.fallbackProvider,
      reason: fallback.reason,
      retryCount: fallback.retryCount,
      extraCostUsdCents: fallback.extraCostUsdCents,
      skipped: fallback.skipped,
    };
  }

  const policyVersion = routing.policyVersion;
  if (!routing.chosen) {
    return {
      policyVersion,
      outcome: 'no_eligible_provider',
      selectedModel: null,
      finalModel: null,
      fallbackCount: 0,
      stop: 'no_eligible_provider',
      detail,
    };
  }

  const selectedModel = modelKey(routing.chosen);
  if (!fallback) {
    return {
      policyVersion,
      outcome: 'selected',
      selectedModel,
      finalModel: selectedModel,
      fallbackCount: 0,
      stop: null,
      detail,
    };
  }

  const { result } = fallback;
  if (result.status === 'succeeded') {
    return {
      policyVersion,
      outcome: 'succeeded',
      selectedModel,
      finalModel: modelKey(result),
      fallbackCount: fallback.fallbackCount,
      stop: null,
      detail,
    };
  }
  return {
    policyVersion,
    outcome: 'failed',
    selectedModel,
    finalModel: fallback.finalProvider,
    fallbackCount: fallback.fallbackCount,
    stop: result.stop,
    detail,
  };
}

export async function recordRoutingDecision(
  client: SqlClient,
  input: {
    tokenHash: string;
    orgId: string;
    jobKey: string;
    taskType: string;
    routing: RoutingDecision;
    fallback?: FallbackRecord;
  },
): Promise<string> {
  const record = toRoutingRecord(input.routing, input.fallback);
  const { rows } = await client.query<{ id: string }>(
    'SELECT record_routing_decision($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb) AS id',
    [
      input.tokenHash,
      input.orgId,
      input.jobKey,
      input.taskType,
      record.policyVersion,
      record.outcome,
      record.selectedModel,
      record.finalModel,
      record.fallbackCount,
      record.stop,
      JSON.stringify(record.detail),
    ],
  );
  return rows[0]!.id;
}
