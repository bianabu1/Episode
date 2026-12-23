# Handoff: Code Red Team Gate 2, Phase 3 and Phase 4

Date: 2026-12-23
Author: Copilot
Phase / task ID: Gate 2 (code), Phase 4 exit pending. Covers Phase 3 and Phase 4 code on this branch.
Branch / commit: feature/EP-0413-routing-engine / see git log for the Gate 2 commit

## Done

- Independent review (security-review agent, read-only) of the Phase 3 and Phase 4 migrations (0007 to 0026) and the provider and API code. It reported no critical or high findings and three low findings.
- Fixes, each with a regression test:
  - RT-0020: `claim_webhook_event` and `release_webhook_event` revoked from PUBLIC (migration 0027). Test: `packages/db/test/real-postgres.test.ts`.
  - RT-0021: break-glass sets the tenant context before the alert insert (migration 0027).
  - RT-0022: the fallback chain applies the shared status and region filters before any submit. Test: `apps/api/test/fallback-chain.test.ts`.
- Real-PostgreSQL test for the least-privilege guard `assertLeastPrivilegeConnection` (RT-0007 required test): refuses the superuser connection, accepts a NOSUPERUSER NOBYPASSRLS login role.
- Independent retest of RT-0020, RT-0021 and RT-0022 (read-only): all pass.
- New open medium finding RT-0023: security-definer functions depend on a bypassing owner for cross-tenant reads. ADR 0015 already requires this to be checked during EP-0204. Owner decision needed on the design.
- Auth lockout test (`packages/auth/test/auth.test.ts`): explicit 30 s timeout. It makes about 20 password checks and exceeded the 5 s default under full-suite load. The assertions are unchanged.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Red Team gate | Passed: no open critical or high findings | `npm run redteam:gate` |
| Real PostgreSQL tests | 8 of 8 pass | `npx vitest run packages/db/test/real-postgres.test.ts` |
| Fallback and routing tests | 40 of 40 pass | `apps/api/test/fallback-chain.test.ts`, `model-routing.test.ts`, `routing-engine.test.ts`, `routing-decisions.test.ts` |
| Typecheck | Pass for api and db | `npm run typecheck -w @episode/api`, `-w @episode/db` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Phase 4 exit approval | The guide requires owner approval after Gate 2 passes. Gate 2 passes now, so the owner decides | Owner |
| RT-0023 owner design (bypassing owner vs non-bypass owner) | Architecture decision under ADR 0015 | Owner |
| Phase 3 Gate 2 as a separate pass | This review covered Phase 3 and Phase 4 together. The tracker uses a single gate id, `G2-phase-4` | Owner (to accept scope) |
| Wiring `assertLeastPrivilegeConnection` into API startup | Not part of this gate. Tested against real Postgres only | Next EP-0204 work |
| Region optional in the fallback chain | Matches routing today. A production caller must pass a region | Next fallback wiring |

## Next step

- Owner approves Phase 4 exit (or lists what to fix). Owner decides RT-0023.
