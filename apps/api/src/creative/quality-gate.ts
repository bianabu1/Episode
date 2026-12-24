// Three-layer media quality gate (EP-0611, guide section 17.5). Layer 1 is deterministic and works on measured
// facts supplied by the caller. Layer 2 is an agent rubric that routes work and never approves it. Layer 3 is a
// human art-director review. Thresholds are configuration per content type and are returned with the decision,
// so they can be stored with the asset's evidence.

export interface TechnicalMeasurements {
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  integratedLoudnessLufs: number;
  clippingRatio: number; // share of samples at full scale, 0 to 1
  frozenFrameRatio: number; // share of frames identical to the previous frame, 0 to 1
  captionLegibilityScore: number | null; // 0 to 100, null when the asset has no captions
  safeZoneViolations: number;
  brandLogoDetected: boolean | null; // null when the check is not detectable for the type
}

export interface TechnicalThresholds {
  minWidth: number;
  minHeight: number;
  minFps: number;
  minDurationSeconds: number;
  maxDurationSeconds: number;
  loudnessLufsRange: [number, number];
  maxClippingRatio: number;
  maxFrozenFrameRatio: number;
  minCaptionLegibility: number;
  maxSafeZoneViolations: number;
  requireBrandLogo: boolean;
}

export interface RubricScores {
  brandFit: number;
  visualQuality: number;
  motionSmoothness: number;
  messageClarity: number;
  platformFit: number;
  textAccuracy: number;
  rightsAndLicensing: number;
}

export interface AgentAssessment {
  scores: RubricScores; // each 0 to 100
  justifications: Partial<Record<keyof RubricScores, string>>;
}

export interface Finding {
  layer: 'technical' | 'agent' | 'human';
  check: string;
  severity: 'fail' | 'warn';
  detail: string;
}

export interface Calibration {
  sampleCount: number;
  correlation: number; // Pearson correlation between agent and human scores, -1 to 1
}

export const CALIBRATION_MIN_SAMPLES = 30;
export const CALIBRATION_MIN_CORRELATION = 0.7;

export function isCalibrationStrong(calibration: Calibration | null): boolean {
  return calibration !== null && calibration.sampleCount >= CALIBRATION_MIN_SAMPLES && calibration.correlation >= CALIBRATION_MIN_CORRELATION;
}

// Pearson correlation over paired agent and human scores from the held-out calibration set.
export function calibrate(pairs: ReadonlyArray<readonly [agent: number, human: number]>): Calibration {
  const n = pairs.length;
  if (n < 2) return { sampleCount: n, correlation: 0 };
  const meanA = pairs.reduce((sum, [a]) => sum + a, 0) / n;
  const meanH = pairs.reduce((sum, [, h]) => sum + h, 0) / n;
  let cov = 0;
  let varA = 0;
  let varH = 0;
  for (const [a, h] of pairs) {
    cov += (a - meanA) * (h - meanH);
    varA += (a - meanA) ** 2;
    varH += (h - meanH) ** 2;
  }
  if (varA === 0 || varH === 0) return { sampleCount: n, correlation: 0 };
  return { sampleCount: n, correlation: cov / Math.sqrt(varA * varH) };
}

export function checkTechnical(m: TechnicalMeasurements, t: TechnicalThresholds): Finding[] {
  const findings: Finding[] = [];
  const fail = (check: string, detail: string) => findings.push({ layer: 'technical', check, severity: 'fail', detail });
  if (m.width < t.minWidth || m.height < t.minHeight) fail('resolution', `${m.width}x${m.height} is below ${t.minWidth}x${t.minHeight}`);
  if (m.fps < t.minFps) fail('fps', `${m.fps} fps is below ${t.minFps}`);
  if (m.durationSeconds < t.minDurationSeconds || m.durationSeconds > t.maxDurationSeconds) {
    fail('duration', `${m.durationSeconds}s is outside ${t.minDurationSeconds} to ${t.maxDurationSeconds}s`);
  }
  const [lo, hi] = t.loudnessLufsRange;
  if (m.integratedLoudnessLufs < lo || m.integratedLoudnessLufs > hi) fail('loudness', `${m.integratedLoudnessLufs} LUFS is outside ${lo} to ${hi}`);
  if (m.clippingRatio > t.maxClippingRatio) fail('clipping', `clipping ratio ${m.clippingRatio} exceeds ${t.maxClippingRatio}`);
  if (m.frozenFrameRatio > t.maxFrozenFrameRatio) fail('frozen_frames', `frozen frame ratio ${m.frozenFrameRatio} exceeds ${t.maxFrozenFrameRatio}`);
  if (m.captionLegibilityScore !== null && m.captionLegibilityScore < t.minCaptionLegibility) {
    fail('caption_legibility', `legibility ${m.captionLegibilityScore} is below ${t.minCaptionLegibility}`);
  }
  if (m.safeZoneViolations > t.maxSafeZoneViolations) fail('safe_zones', `${m.safeZoneViolations} safe-zone violations`);
  if (t.requireBrandLogo && m.brandLogoDetected === false) fail('brand_logo', 'brand logo not detected');
  return findings;
}

// Agent scores route work. A score under the threshold produces a finding with the justification attached.
export function checkAgent(assessment: AgentAssessment, minScore: number): Finding[] {
  return (Object.keys(assessment.scores) as Array<keyof RubricScores>)
    .filter((dimension) => assessment.scores[dimension] < minScore)
    .map((dimension) => ({
      layer: 'agent' as const,
      check: dimension,
      severity: 'warn' as const,
      detail: assessment.justifications[dimension] ?? `score ${assessment.scores[dimension]} is below ${minScore}`,
    }));
}

export interface GateInput {
  technical: TechnicalMeasurements;
  thresholds: TechnicalThresholds;
  assessment: AgentAssessment;
  agentMinScore: number;
  calibration: Calibration | null;
  firstClientDelivery: boolean;
  humanConfidence: number | null; // the agent's own confidence for this asset, 0 to 1, or null
  confidenceFloor: number;
  attemptsUsed: number;
  maxAttempts: number;
}

export type GateDecision =
  | { outcome: 'quarantine'; reason: string; findings: Finding[] }
  | { outcome: 'regenerate'; findings: Finding[] }
  | { outcome: 'escalate'; reason: string; findings: Finding[] }
  | { outcome: 'human_review'; reason: string; findings: Finding[] }
  | { outcome: 'ready_for_delivery'; findings: Finding[] };

// The gate never returns an approval from agent scores alone. Technical failure quarantines the output.
// When the regeneration cap is reached, the task escalates with the findings attached.
export function evaluateGate(input: GateInput): GateDecision {
  const technical = checkTechnical(input.technical, input.thresholds);
  if (technical.some((f) => f.severity === 'fail')) {
    return { outcome: 'quarantine', reason: technical.map((f) => f.check).join(', '), findings: technical };
  }
  const agent = checkAgent(input.assessment, input.agentMinScore);
  const findings = [...technical, ...agent];
  if (agent.length > 0) {
    if (input.attemptsUsed >= input.maxAttempts) {
      return { outcome: 'escalate', reason: 'regeneration cap reached', findings };
    }
    return { outcome: 'regenerate', findings };
  }
  if (input.firstClientDelivery) return { outcome: 'human_review', reason: 'first delivery to a client', findings };
  if (input.humanConfidence !== null && input.humanConfidence < input.confidenceFloor) {
    return { outcome: 'human_review', reason: 'confidence below threshold', findings };
  }
  if (!isCalibrationStrong(input.calibration)) {
    return { outcome: 'human_review', reason: 'agent calibration is weak, so the agent score is advisory', findings };
  }
  return { outcome: 'ready_for_delivery', findings };
}
