# Handoff: Ledger completion (all guide tasks listed)

Date: 2026-12-23
Author: Copilot
Phase / task ID: Ledger (plan.json)
Branch / commit: feature/EP-0413-routing-engine / see git log for the ledger commit

## Done

- `plan.json` now lists all 184 tasks in `EPISODE_Build_Guide.md`. Before this, 114 guide tasks were missing (Phases 0 to 13, mostly Phases 5 to 13).
- The 114 new tasks are `not_started`, except four owner-gated ones marked `blocked` with the reason in `evidence`:
  - EP-0010: owner decision on onboarding scope.
  - EP-0107: GitHub branch protection (owner or repository admin).
  - EP-0211: mail domain and mailbox provider (EP-0111).
  - EP-0408: provider sandbox credentials (EP-0009).
- The plan validates (`npm run plan:validate`).

## Status by phase (blocked and not started)

- Phase 2 is not complete: EP-0209 (invitations), EP-0210 (verification and consent records) are not started; EP-0211 is blocked; EP-0204 is in progress; EP-0208 is blocked.
- Phase 4 exit is not valid: EP-0408 (first real provider verified end to end) needs owner credentials. Gate 2 passed, but the exit condition is not met.
- Phases 5 to 13 are not started.

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Phase 4 exit | EP-0408 needs a real provider | Owner (credentials) |
| Phase 2 exit | EP-0209, EP-0210 not built; EP-0211 blocked | Owner and next build |
| Phases 5 to 13 | Not started | Owner review of scope and order |

## Next step

- Owner reviews the ledger, then decides the order for EP-0209 and EP-0210 and whether Phase 5 starts before Phase 4 exit.
