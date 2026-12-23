# Handoff: G0 readiness and decision package

Date: 2026-12-23
Author: Copilot
Phase / task ID: Gate G0 (in_review)
Branch / commit: feature/EP-0413-routing-engine / see git log for this commit

## Status

- Gate G0 is `in_review` in `plan.json`. No written owner approval is on file (gap G-001, P0).
- Feature work for Phase 1 and later has been built on this branch ahead of G0. The resume protocol says Phase 1 begins only after G0 approval. Work since this point should wait for that approval.
- No new feature work is being started until G0 is decided.

## Decisions needed for G0 (P0 items in `docs/discovery/04-gap-register.md`)

| Gap | What the owner decides | Recommendation | Unblocks |
|---|---|---|---|
| G-001 | Written G0 approval, or a decision to stop Phase 1+ work | Approve in writing, or direct a stop | Phase 1 and later |
| G-002 | Accept or amend ADRs 0001 to 0004 (framework, monorepo, tenancy, auth) | Accept as drafted unless the owner has a reason to change them | Phase 1 foundations |
| G-011 | Provide EP-0009 sandbox credentials | Provide them, or accept EP-0009 as deferred | EP-0009 creative benchmark |

## Boundary gaps awaiting owner acceptance (`docs/audit/EP-0005-boundary-review.md`)

| Gap | Built on this branch | Owner decision left |
|---|---|---|
| G1 webhook dedupe | Migration 0024, durable claim | Accept |
| G2 routing decisions persisted | Migration 0025 | Accept |
| G3 break-glass tenant alerts | Migration 0026 | Accept; decide whether two-person approval is required |
| G4 client grant revoke | Nothing (agency-only revoke kept) | Decide whether clients can revoke |
| G5 unverified providers and customer data | Routing and fallback block unverified providers | Accept; approve EP-0412 and verify a provider |

## Other owner items

- EP-0412: approve the 13 proposed verification items. No live provider sources were fetched.
- EP-0003: review the traceability matrix. Mapping columns are `UNMAPPED` until reviewed.
- Blocked on access or purchase: EP-0111 (domain), EP-0204 (`DATABASE_URL`), EP-0208, EP-0319.

## Decision record

- 2026-12-23, owner reply "approve": G0 approved for the recommendations above. G-001 and G-002 resolved. Boundary gaps G1, G2, G3 (at scope b) and G5 accepted.
- Not decided: G-011 (EP-0009 credentials), G4 (client revoke), G3 two-person approval (a), EP-0412 provider verification, and the EP-0003 mapping columns.

## Next step

- Owner decides the items under "Not decided" when ready. Phase 1 work can continue on the approved scope.
