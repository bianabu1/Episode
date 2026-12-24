// Media QA and library admission (EP-0605, guide section 17.5). An asset enters the library as approved only when all
// three hold: it has a provenance record (EP-0607), it passes the automated technical checks, and a human approved
// this exact asset version. An agent score never admits an asset. A failed check returns structured findings and,
// when regeneration is still allowed, a regeneration option.

import { type Finding, type GateDecision, type TechnicalMeasurements, type TechnicalThresholds, checkTechnical } from './quality-gate.ts';

export interface HumanApproval {
  assetVersion: string;
  reviewerId: string;
  approvedAt: string; // ISO timestamp
}

export type LibraryOutcome =
  | { status: 'approved'; approvedBy: string }
  | { status: 'pending_review'; reason: string }
  | { status: 'blocked'; reason: string }
  | { status: 'rejected'; findings: Finding[]; regeneration: 'regenerate' | 'none' };

export function admitToLibrary(input: {
  assetVersion: string;
  provenanceRecorded: boolean;
  technical: TechnicalMeasurements;
  thresholds: TechnicalThresholds;
  regenerationAllowed: boolean;
  approval: HumanApproval | null;
  // The three-layer gate decision for this asset (EP-0611). A quarantine or regenerate outcome blocks admission.
  qualityDecision?: GateDecision;
}): LibraryOutcome {
  if (!input.provenanceRecorded) return { status: 'blocked', reason: 'no provenance record' };

  const findings = checkTechnical(input.technical, input.thresholds);
  if (findings.some((f) => f.severity === 'fail')) {
    return { status: 'rejected', findings, regeneration: input.regenerationAllowed ? 'regenerate' : 'none' };
  }

  const decision = input.qualityDecision;
  if (decision && (decision.outcome === 'quarantine' || decision.outcome === 'regenerate' || decision.outcome === 'escalate')) {
    const regeneration = decision.outcome === 'regenerate' && input.regenerationAllowed ? 'regenerate' : 'none';
    return { status: 'rejected', findings: decision.findings, regeneration };
  }

  // The approval is bound to a version, so editing an asset after review needs a new approval.
  if (!input.approval || input.approval.assetVersion !== input.assetVersion) {
    return { status: 'pending_review', reason: 'awaiting human approval of this version' };
  }
  return { status: 'approved', approvedBy: input.approval.reviewerId };
}
