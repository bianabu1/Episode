// Release governance (EP-1207, guide section 12). A release goes ahead only when every required check has passed on the exact commit
// being released, and the approval is recorded by a person. A check that is missing counts as failing. A release that fails a
// check is blocked, and the blocking checks are named.

export interface ReleaseCheck {
  name: string;
  commit: string;
  passed: boolean;
}

export interface ReleaseRequest {
  commit: string;
  requiredChecks: readonly string[];
  checks: readonly ReleaseCheck[];
  approvedBy: string | null;
  approverIsAgent: boolean;
}

export function evaluateRelease(request: ReleaseRequest): { releasable: boolean; blockers: string[] } {
  const blockers: string[] = [];
  for (const name of request.requiredChecks) {
    const check = request.checks.find((c) => c.name === name && c.commit === request.commit);
    if (!check) blockers.push(`${name} has no result for ${request.commit}`);
    else if (!check.passed) blockers.push(`${name} failed for ${request.commit}`);
  }
  if (request.approvedBy === null) blockers.push('no approval recorded');
  if (request.approverIsAgent) blockers.push('an agent cannot approve a release');
  return { releasable: blockers.length === 0, blockers };
}
