# Handoff: Identity lifecycle (EP-0209) and terms acceptance (EP-0210)

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0209 (in_progress), EP-0210 (in_progress)
Branch / commit: feature/EP-0413-routing-engine / see git log for this commit

## Done

- EP-0209: `transfer_ownership` (migration 0028). The owner hands the organization to another member in one step. The previous owner becomes an admin. The transfer is audited (`membership.ownership_transferred`). Tests cover the audit row, refusal for non-owners and for the new owner after the transfer, refusal for non-members and self, and the sole-owner guard in `set_membership_role`.
- EP-0210: `terms_acceptances` with `accept_terms` and `terms_accepted` (migration 0029). Acceptance is per version and person. Repeating it keeps the first time. A new version and another person do not inherit an acceptance. Tests cover all three.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Ownership transfer | 4 of 4 pass | `packages/db/test/ownership-transfer.test.ts` |
| Terms acceptance | 3 of 3 pass | `packages/db/test/terms-acceptance.test.ts` |
| db typecheck | Pass | `npm run typecheck -w @episode/db` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| EP-0209: invitation role templates | Not designed. Roles are passed as a parameter today | Owner (role template decision) |
| EP-0209: explicit active organization | Needs a session-level setting and an ADR | Owner or next build |
| EP-0209: organization merge and split rules | Policy decision, not in any ADR | Owner decision |
| EP-0209: agency-to-client ownership transfer | The guide does not define the client account model in enough detail | Owner decision |
| EP-0210: email and organization verification | Needs the mail provider (EP-0111) and an ADR | Owner (EP-0111) |
| EP-0210: owner emergency recovery and MFA | No MFA provider and no documented human recovery process | Owner decision |
| Real PostgreSQL run of the new functions | The new tests run on PGlite (superuser). Grants and RLS are exercised by the EP-0204 real-server suite once these are added there | Next EP-0204 work |

## Next step

- Add the two new flows to the real-PostgreSQL suite (grants are checked there), then decide the active-organization design for EP-0209.
