# Pack 02: Red Team plan, Gate 1 (EP-0012)

Status: prepared for the Red Team lead. Not scheduled. Not approved.

## Purpose
Plan the first independent Red Team review. The rules are already written (docs/redteam/RULES_OF_ENGAGEMENT.md). This pack lists
what the review must cover, so the plan can be approved before any testing starts.

## Scope to confirm
1. Trust boundaries from docs/audit/EP-0005-boundary-review.md (10 boundaries, 19 crossings). Each crossing needs a test or a stated reason it is untested.
2. Tenant isolation. Row-level security on every tenant table, and each tenant function's membership check (see the negative-access suite, packages/db/test/security-negative-access.test.ts).
3. Platform sessions and break-glass (migrations 0004, 0005, 0026).
4. Agent isolation and tool policy (apps/api/src/agents/policy.ts), and the prompt-injection guard.
5. Money paths: credit ledger (migration 0045), budget guards, failure absorption. The Red Team must test that no path spends credits without a reservation.
6. Webhooks: signed, idempotent, deduplicated (migrations 0024, 0027).

## Rules the plan must keep
- Testing only in the sandbox and the throwaway database. No production data, no production secrets.
- Findings are recorded in docs/redteam/findings.json. Only a Red Team retest may close a finding.
- The fix-round limit in the rules of engagement applies (docs/redteam/RULES_OF_ENGAGEMENT.md).

## Open decisions for the plan
- RT-0023: whether security-definer functions may use a bypassing owner (ADR 0015). Owner decision, see pack 05.
- Whether the Red Team may use provider sandboxes. No provider is verified, so the answer must be no until EP-0408 closes.

## Sign-off
Red Team lead: ____________________   Date: __________   Plan approved (yes / no / with changes): __________
Owner approval of scope: ____________________   Date: __________
