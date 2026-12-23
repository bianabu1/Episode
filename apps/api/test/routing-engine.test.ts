import { describe, expect, it } from 'vitest';
import { routeGeneration, type CandidateOutcome, type ModelEntry, type RoutingDecision } from '../src/providers/routing.ts';

function model(overrides: Partial<ModelEntry> & Pick<ModelEntry, 'providerId' | 'modelId'>): ModelEntry {
  return {
    status: 'active',
    priceVersion: '2025-01',
    pricePerUnitUsdCents: 10,
    unitKind: 'job',
    capabilities: [
      { name: 'video_generation', provenance: 'documented' },
      { name: 'native_audio', provenance: 'benchmarked' },
    ],
    qualityScore: 50,
    latencyP50Ms: 1000,
    availability: 0.99,
    dataTermsVerified: true,
    ...overrides,
  };
}

function candidate(decision: RoutingDecision, key: string): CandidateOutcome {
  const found = decision.candidates.find((c) => c.modelKey === key);
  if (!found) throw new Error(`no candidate ${key}`);
  return found;
}

function rejectReason(decision: RoutingDecision, key: string): string {
  const c = candidate(decision, key);
  if (c.eligible) throw new Error(`${key} unexpectedly eligible`);
  return c.reason;
}

const baseTask = { capability: 'video_generation', estimatedUnits: 1 };

describe('routeGeneration data-use terms (G5)', () => {
  it('excludes a provider whose data-use terms are not verified when the task carries customer data', () => {
    const decision = routeGeneration([model({ providerId: 'u', modelId: 'm', dataTermsVerified: false })], baseTask);
    expect(decision.chosen).toBeNull();
    expect(rejectReason(decision, 'u/m')).toBe('data_terms_unverified');
  });

  it('treats a model with no data-terms field as unverified', () => {
    const decision = routeGeneration([model({ providerId: 'u', modelId: 'm', dataTermsVerified: undefined })], baseTask);
    expect(decision.chosen).toBeNull();
  });

  it('allows an unverified provider only for a task that declares no customer data', () => {
    const registry = [model({ providerId: 'u', modelId: 'm', dataTermsVerified: false })];
    expect(routeGeneration(registry, { ...baseTask, customerData: false }).chosen?.providerId).toBe('u');
  });
});

describe('routeGeneration region and policy', () => {
  it('rejects models that do not list the requested region, and models with no region data (fail closed)', () => {
    const decision = routeGeneration(
      [
        model({ providerId: 'a', modelId: 'eu-only', regions: ['eu-west'], qualityScore: 90 }),
        model({ providerId: 'b', modelId: 'no-regions', qualityScore: 90 }),
        model({ providerId: 'c', modelId: 'us', regions: ['us-east'], qualityScore: 10 }),
      ],
      { ...baseTask, region: 'us-east' },
    );
    expect(rejectReason(decision, 'a/eu-only')).toBe('region_not_allowed');
    expect(rejectReason(decision, 'b/no-regions')).toBe('region_not_allowed');
    expect(decision.chosen?.modelId).toBe('us');
  });

  it('ignores regions when the task does not request one', () => {
    const decision = routeGeneration([model({ providerId: 'a', modelId: 'm', regions: ['eu-west'] })], baseTask);
    expect(decision.chosen?.modelId).toBe('m');
  });

  it('echoes the policy version and rejects an empty one', () => {
    const decision = routeGeneration([model({ providerId: 'a', modelId: 'm' })], {
      ...baseTask,
      policyVersion: 'policy-2025-02',
    });
    expect(decision.policyVersion).toBe('policy-2025-02');
    expect(() => routeGeneration([model({ providerId: 'a', modelId: 'm' })], { ...baseTask, policyVersion: '' })).toThrow(
      /policyVersion/,
    );
  });
});

describe('routeGeneration required capabilities', () => {
  it('rejects a model that lacks any mandatory capability', () => {
    const decision = routeGeneration(
      [
        model({ providerId: 'a', modelId: 'video-only', capabilities: [{ name: 'video_generation', provenance: 'documented' }] }),
        model({ providerId: 'b', modelId: 'full' }),
      ],
      { ...baseTask, requiredCapabilities: ['native_audio'] },
    );
    expect(rejectReason(decision, 'a/video-only')).toBe('missing_capability');
    expect(decision.chosen?.modelId).toBe('full');
  });

  it('requires every mandatory capability to be verified, not only present', () => {
    const decision = routeGeneration(
      [
        model({
          providerId: 'a',
          modelId: 'unverified-audio',
          capabilities: [
            { name: 'video_generation', provenance: 'documented' },
            { name: 'native_audio', provenance: 'test_double' },
          ],
        }),
      ],
      { ...baseTask, requiredCapabilities: ['native_audio'] },
    );
    expect(rejectReason(decision, 'a/unverified-audio')).toBe('capability_not_verified');
    expect(decision.chosen).toBeNull();
  });

  it('checks the primary capability together with the required set', () => {
    const decision = routeGeneration([model({ providerId: 'a', modelId: 'm' })], {
      ...baseTask,
      requiredCapabilities: ['native_audio', 'lip_sync'],
    });
    expect(rejectReason(decision, 'a/m')).toBe('missing_capability');
  });
});

describe('routeGeneration explanation and determinism', () => {
  it('records a score breakdown whose parts sum to the candidate score', () => {
    const decision = routeGeneration(
      [
        model({ providerId: 'a', modelId: 'x', qualityScore: 80, pricePerUnitUsdCents: 5, latencyP50Ms: 500 }),
        model({ providerId: 'b', modelId: 'y', qualityScore: 40, pricePerUnitUsdCents: 20, latencyP50Ms: 3000 }),
      ],
      { ...baseTask, preferredProviderId: 'b' },
    );
    const c = candidate(decision, 'b/y');
    if (!c.eligible) throw new Error('expected eligible');
    const { breakdown } = c;
    const sum = breakdown.quality + breakdown.cost + breakdown.latency + breakdown.availability + breakdown.preference;
    expect(sum).toBeCloseTo(c.score, 10);
    expect(breakdown.preference).toBeGreaterThan(0);
  });

  it('returns identical decisions for identical inputs and policy version', () => {
    const registry = [
      model({ providerId: 'a', modelId: 'x', regions: ['us-east'] }),
      model({ providerId: 'b', modelId: 'y', regions: ['us-east'], qualityScore: 70 }),
    ];
    const task = { ...baseTask, region: 'us-east', policyVersion: 'p1' };
    expect(routeGeneration(registry, task)).toEqual(routeGeneration(registry, task));
  });
});
