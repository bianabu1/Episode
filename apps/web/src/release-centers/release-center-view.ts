// QA, security and release centers view model (EP-1107). Shows, for each release candidate, every required check and its result
// on the commit being released. A missing check is shown as missing, never as passed.

export interface CheckResult {
  name: string;
  commit: string;
  passed: boolean;
}

export interface ReleaseCandidate {
  commit: string;
  requiredChecks: readonly string[];
  results: readonly CheckResult[];
  approvedBy: string | null;
}

export interface ReleaseCenterRow {
  check: string;
  status: 'passed' | 'failed' | 'missing';
}

export interface ReleaseCenterView {
  commit: string;
  rows: ReleaseCenterRow[];
  releasable: boolean;
  approval: string;
}

export function buildReleaseCenterView(candidate: ReleaseCandidate): ReleaseCenterView {
  const rows = candidate.requiredChecks.map((name): ReleaseCenterRow => {
    const result = candidate.results.find((r) => r.name === name && r.commit === candidate.commit);
    return { check: name, status: result === undefined ? 'missing' : result.passed ? 'passed' : 'failed' };
  });
  const allPassed = rows.every((r) => r.status === 'passed');
  return {
    commit: candidate.commit,
    rows,
    releasable: allPassed && candidate.approvedBy !== null,
    approval: candidate.approvedBy ?? 'No approval recorded',
  };
}
