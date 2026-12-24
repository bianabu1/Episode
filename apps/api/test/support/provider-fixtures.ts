import { type GenerationRequest } from '../../src/providers/adapter-contract.ts';
import { type FallbackCandidate, type FallbackPolicy } from '../../src/providers/fallback-chain.ts';
import { type ModelEntry } from '../../src/providers/routing.ts';

// Shared fixtures for scenario tests against fake providers (EP-0616, EP-0606). Fixture entries stand in for
// sandbox providers that have passed verification. The fake adapter itself stays labelled test_double, and
// routing refuses test_double claims, so a fake can never serve a real capability.

export const TASK = 'video.generate';
export const policy: FallbackPolicy = { retry: { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 2 }, maxTotalAttempts: 10, maxExtraCostUsdCents: 100 };
export const policies = new Map([[TASK, policy]]);
export const request: GenerationRequest = { idempotencyKey: 'scene-1-attempt-1', prompt: 'a product spin', durationSeconds: 10 };
export const noSleep = async () => {};

export const entry = (providerId: string, price: number): ModelEntry => ({
  providerId,
  modelId: `${providerId}-v1`,
  status: 'active',
  priceVersion: 'v1',
  pricePerUnitUsdCents: price,
  unitKind: 'second',
  capabilities: [{ name: 'text_to_video', provenance: 'documented' }],
  qualityScore: 80,
  latencyP50Ms: 100,
  availability: 0.99,
  regions: ['eu'],
  dataTermsVerified: false,
});

export const candidate = (providerId: string, price: number, submit: FallbackCandidate['submit'], lookup: FallbackCandidate['lookup'] = async () => null): FallbackCandidate => ({
  entry: entry(providerId, price),
  submit,
  lookup,
});

export const fallbackInput = (chain: FallbackCandidate[], overrides: { estimatedUnits?: number; sleep?: (ms: number) => Promise<void> } = {}) => ({
  taskType: TASK,
  request,
  requiredCapabilities: ['text_to_video'],
  estimatedUnits: overrides.estimatedUnits ?? 10,
  customerData: false,
  chain,
  policies,
  random: () => 0,
  sleep: overrides.sleep ?? noSleep,
});
