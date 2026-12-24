# Pack 01: Pre-development audit (EP-0011)

Status: prepared for a human auditor. Not run. Not approved.

## Purpose
Confirm that the foundations the build relies on are true before further development. The audit checks claims, not intentions.

## What the auditor checks
1. The status of each task matches its evidence. Start with the counts: 35 completed, 98 in review, 17 in progress, 9 blocked, 25 not started. Spot-check five in-review tasks by re-running their tests.
2. Cross-document consistency. Start from docs/audit/CROSS_DOCUMENT_CONSISTENCY_REPORT.md and check whether its findings are still open.
3. Security posture. Start from docs/audit/SECURITY_AND_OPERATIONAL_READINESS.md. The real PostgreSQL suite (packages/db/test/real-postgres.test.ts) must run green on the auditor's machine.
4. Testing coverage. Start from docs/audit/TESTING_COVERAGE_AUDIT.md and confirm that new modules have tests that would fail without the change.
5. Provider claims. Provider capabilities are unconfirmed (docs/integrations/PROVIDER_VERIFICATION.md). The audit must not accept any provider claim as verified.

## Known open items the auditor must confirm or close
- EP-0408 (first real provider): blocked on the provider key.
- EP-0111 (mail domain and DNS): blocked on owner purchase.
- EP-0107 (branch protection): blocked on repository admin rights.
- RT-0023 (security-definer functions and the bypassing owner): open, awaiting owner decision (docs/redteam/findings.json).
- Traceability matrix columns are UNMAPPED pending owner review (docs/audit/REQUIREMENTS_TRACEABILITY_MATRIX_FULL.md).

## Evidence to attach
- Output of `npm run plan:validate`, `npm run typecheck`, and the full test run, with the date and commit.
- The auditor's list of re-run tests and their results.

## Sign-off
Auditor name: ____________________   Date: __________   Decision (accept / accept with findings / reject): __________
Notes: ______________________________________________________________
