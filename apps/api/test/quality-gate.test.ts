import { describe, expect, it } from 'vitest';
import {
  type AgentAssessment,
  type GateInput,
  type TechnicalMeasurements,
  type TechnicalThresholds,
  calibrate,
  evaluateGate,
} from '../src/creative/quality-gate.ts';

// EP-0611: seeded bad assets are caught, the agent never approves alone, and weak calibration makes the agent score advisory.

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

const good: TechnicalMeasurements = {
  width: 1080,
  height: 1920,
  fps: 30,
  durationSeconds: 15,
  integratedLoudnessLufs: -14,
  clippingRatio: 0,
  frozenFrameRatio: 0,
  captionLegibilityScore: 90,
  safeZoneViolations: 0,
  brandLogoDetected: true,
};

const passingScores: AgentAssessment = {
  scores: { brandFit: 90, visualQuality: 88, motionSmoothness: 85, messageClarity: 90, platformFit: 92, textAccuracy: 95, rightsAndLicensing: 100 },
  justifications: {},
};

const strongCalibration = { sampleCount: 40, correlation: 0.85 };

const base = (overrides: Partial<GateInput> = {}): GateInput => ({
  technical: good,
  thresholds,
  assessment: passingScores,
  agentMinScore: 70,
  calibration: strongCalibration,
  firstClientDelivery: false,
  humanConfidence: 0.95,
  confidenceFloor: 0.8,
  attemptsUsed: 1,
  maxAttempts: 3,
  ...overrides,
});

describe('media quality gate (EP-0611)', () => {
  it('quarantines seeded technical failures: wrong logo, clipped audio, frozen frames', () => {
    for (const [patch, check] of [
      [{ brandLogoDetected: false }, 'brand_logo'],
      [{ clippingRatio: 0.02 }, 'clipping'],
      [{ frozenFrameRatio: 0.4 }, 'frozen_frames'],
    ] as const) {
      const decision = evaluateGate(base({ technical: { ...good, ...patch } }));
      expect(decision.outcome).toBe('quarantine');
      expect(decision.findings.map((f) => f.check)).toContain(check);
    }
  });

  it('routes an off-brand asset to regeneration with the agent justification attached', () => {
    const assessment: AgentAssessment = {
      scores: { ...passingScores.scores, brandFit: 40 },
      justifications: { brandFit: 'primary color is #3366ff, the brand color is #0a2540' },
    };
    const decision = evaluateGate(base({ assessment }));
    expect(decision.outcome).toBe('regenerate');
    expect(decision.findings).toContainEqual(expect.objectContaining({ check: 'brandFit', detail: expect.stringContaining('#3366ff') }));
  });

  it('escalates to a human once the regeneration cap is reached, with findings attached', () => {
    const assessment: AgentAssessment = { scores: { ...passingScores.scores, visualQuality: 30 }, justifications: {} };
    const decision = evaluateGate(base({ assessment, attemptsUsed: 3, maxAttempts: 3 }));
    expect(decision).toMatchObject({ outcome: 'escalate', reason: 'regeneration cap reached' });
    expect(decision.findings.length).toBeGreaterThan(0);
  });

  it('never approves from agent scores alone: a first client delivery needs a human', () => {
    expect(evaluateGate(base({ firstClientDelivery: true }))).toMatchObject({ outcome: 'human_review', reason: 'first delivery to a client' });
  });

  it('treats the agent score as advisory when calibration is weak, so a human reviews', () => {
    expect(evaluateGate(base({ calibration: { sampleCount: 40, correlation: 0.4 } }))).toMatchObject({
      outcome: 'human_review',
      reason: 'agent calibration is weak, so the agent score is advisory',
    });
    expect(evaluateGate(base({ calibration: null })).outcome).toBe('human_review');
  });

  it('sends a low-confidence asset to a human, and delivers a clean one only when calibration is strong', () => {
    expect(evaluateGate(base({ humanConfidence: 0.5 }))).toMatchObject({ outcome: 'human_review', reason: 'confidence below threshold' });
    expect(evaluateGate(base()).outcome).toBe('ready_for_delivery');
  });

  it('computes the Pearson correlation between agent and human scores', () => {
    expect(calibrate([[1, 2], [2, 4], [3, 6]]).correlation).toBeCloseTo(1, 10);
    expect(calibrate([[1, 6], [2, 4], [3, 2]]).correlation).toBeCloseTo(-1, 10);
    expect(calibrate([[5, 5], [5, 9]]).correlation).toBe(0);
  });
});
