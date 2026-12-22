# Handoff: EP-0413 routing engine

Date: 2026-12-22
Author: Copilot (recovery run, see EPISODE_Resume_Prompt.md)
Phase / task ID: EP-0413
Branch / commit: feature/EP-0413-routing-engine (recovered WIP from master; the pre-change WIP patch is in the commit history)

## Done

- Hard filters: region (fails closed), required capabilities plus primary capability (presence and verified provenance), existing budget, latency, availability, status and exclusion checks.
- `policyVersion` on the task, validated (empty throws) and echoed on the decision.
- Per-candidate `breakdown` (quality, cost, latency, availability, preference) whose sum equals the score.
- ADR 0051 updated for the reject order and new rules.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Routing tests | 18 passed (8 new, 10 existing) | `npx vitest run apps/api/test/routing-engine.test.ts apps/api/test/model-routing.test.ts` |
| API typecheck | Clean | `npm run typecheck --workspace apps/api` |
| Full suite | See commit message | `npx vitest run` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Bounded customer override | Not in the tests; needs role and actor authorization first (EP-0411 gap) | Owner decision |
| Persisting decisions and logs | Needs a migration; EP-0405 and later | Backend |
| Fallback chain | Scoped to EP-0414 | Backend |
| Weight tuning | Weights are fixed defaults, not benchmarked | Owner review |

## Decisions made (and whether delegated)

- Created a task branch from `master` because this repo has no `main`, and prior tasks landed on `master`. Not delegated; confirm with the owner.
- Reject order places `region_not_allowed` after `provider_excluded`. Recorded in ADR 0051. Not delegated; confirm.

## Next step

- Owner review of the ADR 0051 changes and the open decisions above, then merge the branch.
