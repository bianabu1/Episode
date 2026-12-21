import type { CapabilityClaim, CapabilityProvenance } from './adapter-contract.ts';

// Registry and routing (EP-0402). Routing applies hard filters first, then a weighted score over
// the eligible set. Price is one weighted factor, never the only one, so the cheapest model can
// lose to a better one. Every candidate's outcome is returned with its reason.

export type ModelStatus = 'active' | 'deprecated' | 'disabled';

export interface ModelEntry {
  providerId: string;
  modelId: string;
  status: ModelStatus;
  priceVersion: string;
  pricePerUnitUsdCents: number;
  unitKind: string;
  capabilities: CapabilityClaim[];
  qualityScore: number; // 0..100, from benchmarks or documented tiers
  latencyP50Ms: number;
  availability: number; // 0..1
}

export interface RoutingTask {
  capability: string;
  estimatedUnits: number;
  maxCostUsdCents?: number;
  maxLatencyMs?: number;
  preferredProviderId?: string;
  excludedProviderIds?: string[];
}

export type RejectReason =
  | 'status_not_active'
  | 'missing_capability'
  | 'capability_not_verified'
  | 'provider_excluded'
  | 'over_budget'
  | 'over_latency'
  | 'availability_too_low';

export type CandidateOutcome =
  | { modelKey: string; eligible: false; reason: RejectReason }
  | { modelKey: string; eligible: true; score: number; costUsdCents: number };

export interface RoutingDecision {
  chosen: { providerId: string; modelId: string; priceVersion: string; score: number } | null;
  candidates: CandidateOutcome[];
  reason: string;
}

// Only documented or benchmarked capabilities satisfy a routed requirement (EP-0401 provenance).
const VERIFIED_PROVENANCE: ReadonlySet<CapabilityProvenance> = new Set(['documented', 'benchmarked']);
const AVAILABILITY_FLOOR = 0.9;
const PREFERENCE_BONUS = 0.05;
const WEIGHTS = { quality: 0.4, cost: 0.3, latency: 0.2, availability: 0.1 } as const;

export function modelKey(entry: Pick<ModelEntry, 'providerId' | 'modelId'>): string {
  return `${entry.providerId}/${entry.modelId}`;
}

function compareCodePoints(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function assertFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a finite number >= 0`);
}

export function createModelRegistry(entries: ModelEntry[]): ModelEntry[] {
  const seen = new Set<string>();
  for (const entry of entries) {
    const key = modelKey(entry);
    if (seen.has(key)) throw new Error(`duplicate model registry entry: ${key}`);
    seen.add(key);
    if (!Number.isInteger(entry.pricePerUnitUsdCents) || entry.pricePerUnitUsdCents < 0) {
      throw new Error(`invalid price for ${key}`);
    }
    if (!Number.isFinite(entry.qualityScore) || entry.qualityScore < 0 || entry.qualityScore > 100) {
      throw new Error(`invalid quality for ${key}`);
    }
    if (!Number.isFinite(entry.availability) || entry.availability < 0 || entry.availability > 1) {
      throw new Error(`invalid availability for ${key}`);
    }
    assertFiniteNonNegative(entry.latencyP50Ms, `latency for ${key}`);
  }
  return [...entries];
}

// Limit checks are written so that NaN fails closed: a value must be provably within the limit.
function checkEligibility(entry: ModelEntry, task: RoutingTask, units: number): RejectReason | null {
  if (entry.status !== 'active') return 'status_not_active';
  if ((task.excludedProviderIds ?? []).includes(entry.providerId)) return 'provider_excluded';
  const claim = entry.capabilities.find((c) => c.name === task.capability);
  if (!claim) return 'missing_capability';
  if (!VERIFIED_PROVENANCE.has(claim.provenance)) return 'capability_not_verified';
  if (task.maxCostUsdCents !== undefined && !(entry.pricePerUnitUsdCents * units <= task.maxCostUsdCents)) {
    return 'over_budget';
  }
  // An overflowed cost cannot be ranked meaningfully, so it is rejected rather than scored.
  if (!Number.isFinite(entry.pricePerUnitUsdCents * units)) return 'over_budget';
  if (task.maxLatencyMs !== undefined && !(entry.latencyP50Ms <= task.maxLatencyMs)) return 'over_latency';
  if (!(entry.availability >= AVAILABILITY_FLOOR)) return 'availability_too_low';
  return null;
}

// Maps a value onto 0..1 where the best end is 1. A flat set scores 1 for every candidate.
function normalize(value: number, best: number, worst: number): number {
  if (best === worst) return 1;
  return Math.abs(value - worst) / Math.abs(best - worst);
}

export function routeGeneration(registryInput: ModelEntry[], task: RoutingTask): RoutingDecision {
  assertFiniteNonNegative(task.estimatedUnits, 'estimatedUnits');
  if (task.maxCostUsdCents !== undefined) assertFiniteNonNegative(task.maxCostUsdCents, 'maxCostUsdCents');
  if (task.maxLatencyMs !== undefined) assertFiniteNonNegative(task.maxLatencyMs, 'maxLatencyMs');

  const registry = createModelRegistry(registryInput);
  const units = task.estimatedUnits;
  const candidates: CandidateOutcome[] = [];
  const eligible: ModelEntry[] = [];

  for (const entry of registry) {
    const key = modelKey(entry);
    const reason = checkEligibility(entry, task, units);
    if (reason) {
      candidates.push({ modelKey: key, eligible: false, reason });
    } else {
      eligible.push(entry);
    }
  }

  if (eligible.length === 0) {
    return { chosen: null, candidates, reason: 'no eligible model after hard filters' };
  }

  const costs = eligible.map((e) => e.pricePerUnitUsdCents * units);
  const latencies = eligible.map((e) => e.latencyP50Ms);
  const bestCost = Math.min(...costs);
  const worstCost = Math.max(...costs);
  const bestLatency = Math.min(...latencies);
  const worstLatency = Math.max(...latencies);

  const scored = eligible.map((entry) => {
    const costUsdCents = entry.pricePerUnitUsdCents * units;
    const score =
      WEIGHTS.quality * (entry.qualityScore / 100) +
      WEIGHTS.cost * normalize(costUsdCents, bestCost, worstCost) +
      WEIGHTS.latency * normalize(entry.latencyP50Ms, bestLatency, worstLatency) +
      WEIGHTS.availability * entry.availability +
      (task.preferredProviderId === entry.providerId ? PREFERENCE_BONUS : 0);
    return { entry, score, costUsdCents };
  });

  // Deterministic order: highest score, then provider and model IDs (code-point order, locale-independent).
  scored.sort((a, b) => b.score - a.score || compareCodePoints(modelKey(a.entry), modelKey(b.entry)));

  for (const { entry, score, costUsdCents } of scored) {
    candidates.push({ modelKey: modelKey(entry), eligible: true, score, costUsdCents });
  }

  const winner = scored[0];
  if (!winner) return { chosen: null, candidates, reason: 'no eligible model after hard filters' };
  return {
    chosen: {
      providerId: winner.entry.providerId,
      modelId: winner.entry.modelId,
      priceVersion: winner.entry.priceVersion,
      score: winner.score,
    },
    candidates,
    reason: `highest weighted score among ${eligible.length} eligible model(s)`,
  };
}
