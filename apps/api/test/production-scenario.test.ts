import { describe, expect, it } from 'vitest';
import { type AgentAssessment, type GateInput, type TechnicalMeasurements, type TechnicalThresholds, evaluateGate } from '../src/creative/quality-gate.ts';
import { planRegeneration } from '../src/creative/regeneration.ts';
import { CONTENT_TYPES, type ContentType, requireOfferable } from '../src/creative/content-types.ts';
import { type GenerationRequest, ProviderError } from '../src/providers/adapter-contract.ts';
import { createInMemoryCreditHold } from '../src/providers/credit-hold.ts';
import { type FallbackCandidate, type FallbackPolicy, runWithFallback } from '../src/providers/fallback-chain.ts';
import { createFakeProviderAdapter } from '../src/providers/fake-adapter.ts';
import { type ModelEntry } from '../src/providers/routing.ts';
import { UnknownProviderOutcomeError, createInMemoryUsageRecords, runBillable } from '../src/providers/usage-records.ts';

// EP-0616: a production scenario run against fake providers only, with failure injected at each step.
// Customer data is excluded (customerData: false), because no provider has verified data terms (G5).
// Steps not composed here (asset storage, delivery, cost reporting views) are listed in the handoff note.

const TASK = 'video.generate';
const policy: FallbackPolicy = { retry: { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 2 }, maxTotalAttempts: 10, maxExtraCostUsdCents: 100 };
const policies = new Map([[TASK, policy]]);
const noSleep = async () => {};
const request: GenerationRequest = { idempotencyKey: 'scene-1-attempt-1', prompt: 'a product spin', durationSeconds: 10 };

// Fixture entries stand in for sandbox providers that have passed verification. The fake adapter itself stays
// labelled test_double, and routing refuses test_double claims, so a fake can never serve a real capability.
const entry = (providerId: string, price: number): ModelEntry => ({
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

// Submit and lookup are scripted per step, so each failure is explicit.
const candidate = (providerId: string, price: number, submit: FallbackCandidate['submit'], lookup: FallbackCandidate['lookup'] = async () => null): FallbackCandidate => ({
  entry: entry(providerId, price),
  submit,
  lookup,
});

const unavailable = () => new ProviderError({ kind: 'unavailable', retry: 'retryable', message: 'service unavailable' });

const fallbackInput = (chain: FallbackCandidate[], overrides: { estimatedUnits?: number } = {}) => ({
  taskType: TASK,
  request,
  requiredCapabilities: ['text_to_video'],
  estimatedUnits: overrides.estimatedUnits ?? 10,
  customerData: false,
  chain,
  policies,
  random: () => 0,
  sleep: noSleep,
});

const thresholds: TechnicalThresholds = {
  minWidth: 1080,
  minHeight: 1920,
  minFps: 24,
  minDurationSeconds: 5,
  maxDurationSeconds: 60,
  loudnessLufsRange: [-16, -12],
  maxClippingRatio: 0.001,
  maxFrozenFrameRatio: 0.05,
  minCaptionLegibility: 70,
  maxSafeZoneViolations: 0,
  requireBrandLogo: true,
};
const goodMeasurements: TechnicalMeasurements = {
  width: 1080,
  height: 1920,
  fps: 30,
  durationSeconds: 10,
  integratedLoudnessLufs: -14,
  clippingRatio: 0,
  frozenFrameRatio: 0,
  captionLegibilityScore: 90,
  safeZoneViolations: 0,
  brandLogoDetected: true,
};
const goodAssessment: AgentAssessment = {
  scores: { brandFit: 90, visualQuality: 88, motionSmoothness: 85, messageClarity: 90, platformFit: 92, textAccuracy: 95, rightsAndLicensing: 100 },
  justifications: {},
};
const gateInput = (overrides: Partial<GateInput>): GateInput => ({
  technical: goodMeasurements,
  thresholds,
  assessment: goodAssessment,
  agentMinScore: 70,
  calibration: { sampleCount: 40, correlation: 0.85 },
  firstClientDelivery: true,
  humanConfidence: 0.95,
  confidenceFloor: 0.8,
  attemptsUsed: 1,
  maxAttempts: 3,
  ...overrides,
});

// A test-only catalogue in which the short-form path is verified, so the rest of the scenario can run.
const verifiedCatalogue: ContentType[] = CONTENT_TYPES.map((type) => (type.id === 'short_form_video' ? { ...type, pathVerified: true } : type));

describe('production scenario with failure injection (EP-0616)', () => {
  it('step 1: refuses to start a content type whose path is not verified', () => {
    expect(() => requireOfferable(CONTENT_TYPES, new Set(['short_form_video']), 'short_form_video')).toThrow(/not offered/);
    expect(requireOfferable(verifiedCatalogue, new Set(['short_form_video']), 'short_form_video').id).toBe('short_form_video');
  });

  it('step 2: falls back to the second provider after the primary is unavailable, and records why', async () => {
    const primaryCalls: string[] = [];
    const primary = candidate('primary', 10, async (req) => {
      primaryCalls.push(req.idempotencyKey);
      throw unavailable();
    });
    const secondary = candidate('secondary', 10, (req) => createFakeProviderAdapter().submit(req));

    const record = await runWithFallback(fallbackInput([primary, secondary]));

    expect(record.result).toMatchObject({ status: 'succeeded', providerId: 'secondary' });
    expect(record).toMatchObject({ originalProvider: 'primary/primary-v1', fallbackCount: 1, reason: 'unavailable' });
    expect(primaryCalls).toHaveLength(3);
  });

  it('step 3: a timeout after the job was created reconciles by key and never submits a second job', async () => {
    const provider = createFakeProviderAdapter();
    const jobIds = new Set<string>();
    const submits: string[] = [];
    const flaky = candidate(
      'primary',
      10,
      async (req) => {
        submits.push(req.idempotencyKey);
        const { jobId } = await provider.submit(req);
        jobIds.add(jobId);
        throw new ProviderError({ kind: 'timeout', retry: 'reconcile_first', message: 'timed out after submit' });
      },
      async (req) => provider.submit(req),
    );

    const record = await runWithFallback(fallbackInput([flaky]));

    expect(record.result.status).toBe('succeeded');
    expect(submits).toHaveLength(1);
    expect(jobIds.size).toBe(1);
  });

  it('step 4: a fallback that would exceed the extra-cost cap is skipped, and the chain stops with providers exhausted', async () => {
    const primary = candidate('primary', 10, async () => {
      throw unavailable();
    });
    // 12 cents per second over 10 seconds is 120, above the 100-cent cap for fallbacks.
    const expensive = candidate('secondary', 12, (req) => createFakeProviderAdapter().submit(req));

    const record = await runWithFallback(fallbackInput([primary, expensive]));

    expect(record.result).toEqual({ status: 'failed', stop: 'providers_exhausted' });
    expect(record.skipped).toEqual([{ modelKey: 'secondary/secondary-v1', reason: 'over_budget' }]);
  });

  it('step 5: a finished job is billed once and its hold is finalized to the actual cost', async () => {
    const holds = createInMemoryCreditHold();
    const usage = createInMemoryUsageRecords();
    const provider = createFakeProviderAdapter({ costPerJobUsdCents: 100 });
    const holdId = holds.reserve('job-1', 100);

    const { jobId } = await provider.submit(request);
    const report = await runBillable(
      usage,
      { orgId: 'org-1', taskId: 't-1', jobId, attempt: 1, provider: 'fake', model: 'fake-v1', quantity: 10, unit: 'second', priceVersion: 'v1', estimatedMicros: 1_000_000, creditHoldId: holdId },
      async () => {
        const usageReport = await provider.usage(jobId);
        return { value: usageReport, actualMicros: usageReport.costUsdCents * 10_000 };
      },
    );
    holds.finalize(holdId, report.costUsdCents);

    expect(holds.holdState(holdId)).toBe('finalized');
    expect(usage.listForJob(jobId)).toMatchObject([{ outcome: 'succeeded', actualMicros: 1_000_000 }]);
  });

  it('step 6: an unknown provider outcome keeps the hold reserved, so no money is released on a possible charge', async () => {
    const holds = createInMemoryCreditHold();
    const usage = createInMemoryUsageRecords();
    const holdId = holds.reserve('job-2', 100);

    await expect(
      runBillable(
        usage,
        { orgId: 'org-1', taskId: 't-1', jobId: 'job-2', attempt: 1, provider: 'fake', model: 'fake-v1', quantity: 10, unit: 'second', priceVersion: 'v1', estimatedMicros: 1_000_000, creditHoldId: holdId },
        async () => {
          throw new UnknownProviderOutcomeError('connection dropped after submit');
        },
      ),
    ).rejects.toThrow(/connection dropped/);

    expect(usage.listForJob('job-2')).toMatchObject([{ outcome: 'unknown' }]);
    expect(holds.holdState(holdId)).toBe('held');
  });

  it('step 7: a bad output is quarantined, regenerated on an untried provider, and the good retry waits for a human', async () => {
    const first = evaluateGate(gateInput({ technical: { ...goodMeasurements, clippingRatio: 0.02 } }));
    expect(first.outcome).toBe('quarantine');

    const plan = planRegeneration({ attemptsUsed: 1, maxAttempts: 3, providersTried: ['primary/primary-v1'], candidateProviders: ['primary/primary-v1', 'secondary/secondary-v1'], findings: first.findings });
    expect(plan).toMatchObject({ action: 'regenerate', suggestedProvider: 'secondary/secondary-v1' });

    const second = evaluateGate(gateInput({ attemptsUsed: 2 }));
    expect(second).toMatchObject({ outcome: 'human_review', reason: 'first delivery to a client' });
  });
});
