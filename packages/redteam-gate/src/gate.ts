export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type FindingStatus = 'open' | 'in_progress' | 'fixed_pending_retest' | 'closed' | 'accepted_exception';

export interface Exception {
  approver: string;
  reason: string;
  expires: string;
}

export interface Retest {
  passed: boolean;
  by: string;
  date: string;
}

export interface Finding {
  id: string;
  gate: string;
  severity: Severity;
  status: FindingStatus;
  owner: string;
  exception: Exception | null;
  retest: Retest | null;
}

export interface GateProblem {
  id: string;
  message: string;
}

export interface GateResult {
  /** Open critical or high findings. These fail the phase-exit check. */
  blocking: GateProblem[];
  /** Records that break the tracker rules, such as closing without a passing retest by someone else. */
  invalid: GateProblem[];
}

const blockingSeverities: ReadonlySet<Severity> = new Set(['critical', 'high']);

function isLiveException(finding: Finding, now: Date): boolean {
  const { exception } = finding;
  return exception !== null && Date.parse(exception.expires) > now.getTime();
}

/**
 * Evaluates the Red Team findings tracker for a phase-exit check.
 *
 * Rules:
 * - A finding is closed only with a passing retest by someone other than its owner.
 * - An accepted exception needs an approver other than the owner and a future expiry.
 *   An expired exception counts as open again.
 * - Any finding that is not closed and has a live exception is open. Open critical or
 *   high findings block the phase exit.
 */
export function evaluateFindings(findings: readonly Finding[], now: Date = new Date()): GateResult {
  const blocking: GateProblem[] = [];
  const invalid: GateProblem[] = [];
  const seen = new Set<string>();

  for (const finding of findings) {
    if (seen.has(finding.id)) {
      invalid.push({ id: finding.id, message: 'duplicate finding id' });
    }
    seen.add(finding.id);

    if (finding.status === 'closed') {
      const retest = finding.retest;
      if (!retest || !retest.passed || retest.by === finding.owner) {
        invalid.push({
          id: finding.id,
          message: 'closed without a passing retest by someone other than the owner',
        });
      }
      continue;
    }

    if (finding.status === 'accepted_exception') {
      const exception = finding.exception;
      if (!exception || exception.approver === finding.owner) {
        invalid.push({
          id: finding.id,
          message: 'accepted exception needs an approver other than the owner',
        });
        continue;
      }
      if (isLiveException(finding, now)) {
        continue;
      }
    }

    if (blockingSeverities.has(finding.severity)) {
      blocking.push({
        id: finding.id,
        message: `${finding.severity} finding is ${finding.status === 'accepted_exception' ? 'exception expired or invalid' : 'not closed'}`,
      });
    }
  }

  return { blocking, invalid };
}
