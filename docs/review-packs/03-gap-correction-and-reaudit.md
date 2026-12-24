# Pack 03: Correct gaps and re-audit (EP-0013)

Status: prepared for the owner and the auditor. Not run. Not approved.

## Purpose
Close the gaps the audit and the boundary review found, then re-audit to confirm each one is closed. A gap is closed only with evidence
the auditor can re-run.

## Gaps to work through (from the gap register and the boundary review)
- Boundary gap G4 is open in docs/audit/EP-0005-boundary-review.md. Read that file for its current wording before acting.
- G1, G2, G3 (scope b), and G5 are recorded as addressed in migrations 0024, 0025, 0026, and as blocked customer data for unverified providers.
- Register entries G-001 to G-021 are in docs/discovery/04-gap-register.md. Each has a status there; the auditor must reconcile them with plan.json.
- Known gaps from earlier packs: RT-0023, traceability columns UNMAPPED, EP-0005 items G8 (authorization traced line by line for C10 and C13).

## Re-audit steps
1. For each gap, record: the gap id, the change that closes it (commit), the test that would fail without the change, and the auditor's re-run result.
2. Re-run the full test suite and the real PostgreSQL suite on the auditor's machine.
3. Downgrade any status that lacks evidence. Do not upgrade a status on the developer's word.

## Evidence template (one row per gap)
| Gap | Closing commit | Test that fails without it | Auditor re-run result | Closed (yes / no) |
|---|---|---|---|---|
|  |  |  |  |  |

## Sign-off
Owner: ____________________   Date: __________
Auditor: ____________________   Date: __________   Re-audit accepted (yes / no / partly): __________
