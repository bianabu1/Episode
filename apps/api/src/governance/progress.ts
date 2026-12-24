// Evidence-based progress (EP-1105, guide section 11). Progress comes only from verified evidence: approved requirements, test
// plans, commits, pull requests, passed builds, scans, reviews, merges and verified deployments. An estimate is shown apart from
// verified completion. A self-reported percentage from an agent is never proof, and a task with no linked evidence can never
// display as verified.

export const EVIDENCE_KINDS = ['requirement', 'test_plan', 'commit', 'pull_request', 'build', 'scan', 'review', 'merge', 'deployment'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export interface Evidence {
  kind: EvidenceKind;
  ref: string;
  passed: boolean; // for builds, scans and reviews; true for records with no pass state
}

export interface TaskProgress {
  taskId: string;
  estimatedPercent: number | null; // as reported by a person or agent; advisory only
  evidence: readonly Evidence[];
  requiredEvidence: readonly EvidenceKind[];
}

export type DisplayedProgress =
  | { verified: true; percent: 100; missing: [] }
  | { verified: false; verifiedPercent: number; missing: EvidenceKind[]; estimatedPercent: number | null };

export function displayedProgress(task: TaskProgress): DisplayedProgress {
  const satisfied = new Set(task.evidence.filter((e) => e.passed).map((e) => e.kind));
  const missing = task.requiredEvidence.filter((kind) => !satisfied.has(kind));
  if (task.requiredEvidence.length === 0 || missing.length > 0) {
    const verifiedPercent = task.requiredEvidence.length === 0 ? 0 : Math.round(((task.requiredEvidence.length - missing.length) / task.requiredEvidence.length) * 100);
    return { verified: false, verifiedPercent, missing, estimatedPercent: task.estimatedPercent };
  }
  return { verified: true, percent: 100, missing: [] };
}
