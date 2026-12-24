// CI, PR and build evidence (EP-1106, guide section 11). A check result counts as evidence only for the exact commit it ran on. A
// check that did not succeed is a failure, and a check with no result for the commit is missing. Neither counts as passed.

import { type Evidence, type EvidenceKind } from './progress.ts';

export interface CheckRun {
  name: string;
  headSha: string;
  conclusion: 'success' | 'failure' | 'cancelled' | 'skipped' | 'neutral' | null;
  completedAt: string | null;
}

export interface CheckMapping {
  checkName: string;
  kind: EvidenceKind;
}

export function ciEvidenceFor(commit: string, runs: readonly CheckRun[], mappings: readonly CheckMapping[]): {
  evidence: Evidence[];
  missing: string[];
} {
  const evidence: Evidence[] = [];
  const missing: string[] = [];
  for (const mapping of mappings) {
    const run = runs.find((r) => r.name === mapping.checkName && r.headSha === commit && r.completedAt !== null);
    if (!run) {
      missing.push(mapping.checkName);
      continue;
    }
    evidence.push({ kind: mapping.kind, ref: `${run.name}@${run.headSha.slice(0, 12)}`, passed: run.conclusion === 'success' });
  }
  return { evidence, missing };
}

export function pullRequestEvidence(input: { commit: string; approvedReviews: number; mergedInto: string | null }): Evidence[] {
  return [
    { kind: 'review', ref: `reviews@${input.commit.slice(0, 12)}`, passed: input.approvedReviews > 0 },
    { kind: 'merge', ref: input.mergedInto ? `merged-into:${input.mergedInto}` : 'not-merged', passed: input.mergedInto !== null },
  ];
}
