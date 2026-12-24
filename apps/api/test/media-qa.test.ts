import { describe, expect, it } from 'vitest';
import { type TechnicalMeasurements, type TechnicalThresholds } from '../src/creative/quality-gate.ts';
import { admitToLibrary } from '../src/creative/media-qa.ts';

// EP-0605: an asset is admitted only with provenance, passing technical checks and a human approval of its version.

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
  requireBrandLogo: false,
};
const good: TechnicalMeasurements = {
  width: 1080,
  height: 1920,
  fps: 30,
  durationSeconds: 12,
  integratedLoudnessLufs: -14,
  clippingRatio: 0,
  frozenFrameRatio: 0,
  captionLegibilityScore: 90,
  safeZoneViolations: 0,
  brandLogoDetected: null,
};
const base = {
  assetVersion: 'v1',
  provenanceRecorded: true,
  technical: good,
  thresholds,
  regenerationAllowed: true,
  approval: { assetVersion: 'v1', reviewerId: 'art-director-1', approvedAt: '2026-06-01T10:00:00Z' },
};

describe('media QA and library admission (EP-0605)', () => {
  it('admits an asset only when a human approved this version', () => {
    expect(admitToLibrary(base)).toEqual({ status: 'approved', approvedBy: 'art-director-1' });
    expect(admitToLibrary({ ...base, approval: null })).toEqual({ status: 'pending_review', reason: 'awaiting human approval of this version' });
  });

  it('does not carry an approval over to an edited version', () => {
    expect(admitToLibrary({ ...base, assetVersion: 'v2' }).status).toBe('pending_review');
  });

  it('rejects a failed check with structured findings and a regeneration option', () => {
    const outcome = admitToLibrary({ ...base, technical: { ...good, width: 720, height: 1280 } });
    expect(outcome).toMatchObject({ status: 'rejected', regeneration: 'regenerate' });
    expect(outcome.status === 'rejected' && outcome.findings).toEqual([
      expect.objectContaining({ layer: 'technical', check: 'resolution', severity: 'fail' }),
    ]);
  });

  it('offers no regeneration once the cap has been reached', () => {
    expect(admitToLibrary({ ...base, technical: { ...good, fps: 12 }, regenerationAllowed: false })).toMatchObject({ status: 'rejected', regeneration: 'none' });
  });

  it('blocks an asset with no provenance record, even when it passes and is approved', () => {
    expect(admitToLibrary({ ...base, provenanceRecorded: false })).toEqual({ status: 'blocked', reason: 'no provenance record' });
  });

  it('refuses an approved asset whose three-layer gate quarantined it (EP-0611)', () => {
    const quarantined = { outcome: 'quarantine' as const, reason: 'clipping', findings: [{ layer: 'technical' as const, check: 'clipping', severity: 'fail' as const, detail: 'clipping ratio 0.02' }] };
    expect(admitToLibrary({ ...base, qualityDecision: quarantined })).toMatchObject({ status: 'rejected', regeneration: 'none' });
    const regenerate = { outcome: 'regenerate' as const, findings: quarantined.findings };
    expect(admitToLibrary({ ...base, qualityDecision: regenerate })).toMatchObject({ status: 'rejected', regeneration: 'regenerate' });
  });
});
