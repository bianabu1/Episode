# Handoff: Routing and fallback decision records (G2)

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0413, EP-0414 (in_review); closes implementation of EP-0005 gap G2
Branch / commit: feature/EP-0413-routing-engine / see git log for the G2 commit

## Done

- `database/migrations/0025_routing_decisions.sql`: table `provider_routing_decisions` with tenant RLS (`FORCE`). `record_routing_decision` checks the caller's role through `campaign_actor` and `campaign_role_can_write`, then inserts. Only `episode_app` may execute it.
- `apps/api/src/providers/routing-decisions.ts`: `toRoutingRecord` maps a routing decision and its fallback record to the stored shape. It refuses a decision with no policy version. `recordRoutingDecision` calls the function.
- `apps/api/src/providers/fallback-chain.ts`: `FallbackRecord` gains `fallbackCount`, the number of providers entered after the original. Previously only the last fallback provider was kept.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Decision mapping (no eligible, selected, fallback succeeded, fallback failed, missing policy) | Pass | `apps/api/test/routing-decisions.test.ts` |
| Stored row carries policy version, final model, fallback count, candidates | Pass | same file (PGlite) |
| Client viewer write rejected (SQLSTATE 42501) | Pass | same file |
| Fallback and routing regression | Pass | `apps/api/test/fallback-chain.test.ts`, `routing-engine.test.ts` |
| Migration applies | Pass | `packages/db/test` |
| API typecheck | Pass | `npm run typecheck -w @episode/api` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| A live job path that calls `recordRoutingDecision` | No job service exists yet; the function is ready for one | EP-0403 / job service follow-up |
| Cross-tenant RLS read test | PGlite runs as superuser, which bypasses RLS; needs a SET ROLE test | Owner or next task |
| Retention of routing decisions | No retention rule defined | Owner (data retention) |
| Owner acceptance of G2 | Boundary review requires owner approval before a gap is closed | Owner |

## Decisions made (and whether delegated)

- Stored a decision table with the outcome, stop reason and candidate detail in `jsonb`, following the recommendation (a) in EP-0005.
- The writer is checked by role, as in `create_scene`. System jobs with no user session cannot write yet; this is a known limit for the job path follow-up.

## Next step

- Owner to accept G2. Then wire the job path to call `recordRoutingDecision` after every routing and fallback decision.
