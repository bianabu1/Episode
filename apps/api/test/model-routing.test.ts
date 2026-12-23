import { describe, expect, it } from 'vitest';
import { createModelRegistry, modelKey, routeGeneration, type ModelEntry } from '../src/providers/routing.ts';

function model(overrides: Partial<ModelEntry> & Pick<ModelEntry, 'providerId' | 'modelId'>): ModelEntry {
  return {
    status: 'active',
    priceVersion: '2025-01',
    pricePerUnitUsdCents: 10,
    unitKind: 'job',
    capabilities: [{ name: 'text', provenance: 'documented' }],
    qualityScore: 50,
    latencyP50Ms: 1000,
    availability: 0.99,
    dataTermsVerified: true,
    ...overrides,
  };
}

const task = { capability: 'text', estimatedUnits: 1 };

function rejectReason(decision: ReturnType<typeof routeGeneration>, key: string) {
  const outcome = decision.candidates.find((c) => c.modelKey === key);
  return outcome && !outcome.eligible ? outcome.reason : undefined;
}

describe('routeGeneration data-use terms (G5)', () => {
  it('excludes a provider whose data-use terms are not verified when the task carries customer data', () => {
    const decision = routeGeneration([model({ providerId: 'u', modelId: 'm', dataTermsVerified: false })], task);
    expect(decision.chosen).toBeNull();
    expect(decision.candidates).toEqual([{ modelKey: 'u/m', eligible: false, reason: 'data_terms_unverified' }]);
  });

  it('treats a model with no data-terms field as unverified', () => {
    const decision = routeGeneration([model({ providerId: 'u', modelId: 'm', dataTermsVerified: undefined })], task);
    expect(decision.chosen).toBeNull();
  });

  it('allows an unverified provider only for a task that declares no customer data', () => {
    const registry = [model({ providerId: 'u', modelId: 'm', dataTermsVerified: false })];
    expect(routeGeneration(registry, { ...task, customerData: false }).chosen?.providerId).toBe('u');
  });
});

describe('routeGeneration', () => {
  it('never routes to a test double or undocumented capability', () => {
    const registry = createModelRegistry([
      model({ providerId: 'fake', modelId: 'm', capabilities: [{ name: 'text', provenance: 'test_double' }] }),
      model({ providerId: 'real', modelId: 'm', qualityScore: 10 }),
    ]);
    const decision = routeGeneration(registry, task);
    expect(decision.chosen?.providerId).toBe('real');
    expect(rejectReason(decision, 'fake/m')).toBe('capability_not_verified');
  });

  it('does not choose the cheapest model when a better one is eligible', () => {
    const registry = createModelRegistry([
      model({ providerId: 'cheap', modelId: 'm', pricePerUnitUsdCents: 1, qualityScore: 20, latencyP50Ms: 4000 }),
      model({ providerId: 'best', modelId: 'm', pricePerUnitUsdCents: 8, qualityScore: 95, latencyP50Ms: 800 }),
    ]);
    expect(routeGeneration(registry, task).chosen?.providerId).toBe('best');
  });

  it('records a reason for each rejected candidate', () => {
    const registry = createModelRegistry([
      model({ providerId: 'a', modelId: 'm', status: 'disabled' }),
      model({ providerId: 'b', modelId: 'm', capabilities: [] }),
      model({ providerId: 'c', modelId: 'm', pricePerUnitUsdCents: 500 }),
      model({ providerId: 'd', modelId: 'm', availability: 0.5 }),
      model({ providerId: 'e', modelId: 'm' }),
    ]);
    const decision = routeGeneration(registry, { ...task, maxCostUsdCents: 100 });
    expect(rejectReason(decision, 'a/m')).toBe('status_not_active');
    expect(rejectReason(decision, 'b/m')).toBe('missing_capability');
    expect(rejectReason(decision, 'c/m')).toBe('over_budget');
    expect(rejectReason(decision, 'd/m')).toBe('availability_too_low');
    expect(decision.chosen?.providerId).toBe('e');
  });

  it('honors provider exclusions and returns no choice when nothing is eligible', () => {
    const registry = createModelRegistry([model({ providerId: 'only', modelId: 'm' })]);
    const decision = routeGeneration(registry, { ...task, excludedProviderIds: ['only'] });
    expect(decision.chosen).toBeNull();
    expect(rejectReason(decision, 'only/m')).toBe('provider_excluded');
  });

  it('rejects non-finite or negative task inputs instead of bypassing limits', () => {
    const registry = createModelRegistry([model({ providerId: 'p', modelId: 'm' })]);
    expect(() => routeGeneration(registry, { ...task, estimatedUnits: Number.NaN })).toThrow('estimatedUnits');
    expect(() => routeGeneration(registry, { ...task, estimatedUnits: -1 })).toThrow('estimatedUnits');
    expect(() => routeGeneration(registry, { ...task, maxCostUsdCents: Number.NaN })).toThrow('maxCostUsdCents');
    expect(() => routeGeneration(registry, { ...task, maxLatencyMs: -5 })).toThrow('maxLatencyMs');
  });

  it('fails closed on a raw registry entry with NaN availability', () => {
    expect(() => routeGeneration([model({ providerId: 'p', modelId: 'm', availability: Number.NaN })], task)).toThrow(
      'invalid availability',
    );
  });

  it('rejects an overflowed cost instead of letting it corrupt scores', () => {
    const registry = createModelRegistry([
      model({ providerId: 'a', modelId: 'cheap', pricePerUnitUsdCents: 10 }),
      model({ providerId: 'b', modelId: 'huge', pricePerUnitUsdCents: 10 }),
    ]);
    const decision = routeGeneration(registry, { ...task, estimatedUnits: 1e308 });
    expect(decision.candidates.every((c) => !c.eligible)).toBe(true);
    expect(decision.chosen).toBeNull();
  });

  it('is deterministic when scores tie', () => {
    const registry = createModelRegistry([
      model({ providerId: 'z', modelId: 'm' }),
      model({ providerId: 'a', modelId: 'm' }),
    ]);
    expect(routeGeneration(registry, task).chosen?.providerId).toBe('a');
  });
});

describe('createModelRegistry', () => {
  it('rejects duplicate provider/model pairs', () => {
    expect(() => createModelRegistry([model({ providerId: 'p', modelId: 'm' }), model({ providerId: 'p', modelId: 'm' })])).toThrow(
      'duplicate model registry entry: p/m',
    );
  });

  it('rejects out-of-range quality and non-integer prices', () => {
    expect(() => createModelRegistry([model({ providerId: 'p', modelId: 'm', qualityScore: 101 })])).toThrow();
    expect(() => createModelRegistry([model({ providerId: 'p', modelId: 'm', pricePerUnitUsdCents: 1.5 })])).toThrow();
    expect(modelKey({ providerId: 'p', modelId: 'm' })).toBe('p/m');
  });
});
