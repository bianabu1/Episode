# Handoff: EP-0414 fallback chain

Date: 2026-12-22
Author: Copilot (EPISODE build run)
Phase / task ID: EP-0414
Branch / commit: feature/EP-0413-routing-engine (EP-0414 committed on top of EP-0413)

## Done

- `runWithFallback` in `apps/api/src/providers/fallback-chain.ts`: pure, with injected `submit`, `lookup`, `random`, and `sleep`.
- Fallback triggers: `unavailable` and `rate_limited` only. `invalid_request`, `auth`, `content_rejected`, and `unknown` stop the chain.
- Timeouts (or any `reconcile_first` outcome) are looked up by idempotency key before any retry or fallback. If nothing is found, the same key is resubmitted to the same provider. If the outcome is still unknown after the attempt ceiling, the chain stops with `outcome_unknown` and does not fall back.
- Retry and backoff reuse `decideRetry` from EP-0403. No duplicate backoff logic.
- Providers without a verified required capability are skipped and recorded. The check is `missingRequirement`, shared with routing (EP-0413).
- Caps: `maxTotalAttempts` across the chain, `RetryPolicy.maxAttempts` per provider, and `maxExtraCostUsdCents` on fallback providers.
- Fallback record: original provider, final provider, fallback provider, trigger reason, retry count, extra cost, skipped providers, and result.
- Task types with no policy throw (fail closed).

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Fallback tests | 7 passed | `npx vitest run apps/api/test/fallback-chain.test.ts` |
| Routing tests | 25 passed across 3 files (with EP-0413 tests) | `npx vitest run apps/api/test/fallback-chain.test.ts apps/api/test/routing-engine.test.ts apps/api/test/model-routing.test.ts` |
| API typecheck | Clean | `npm run typecheck --workspace apps/api` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Job-level `failed` status as a fallback trigger | Would need status polling after a charged submit; needs owner decision on the charge risk | Owner decision |
| Per-task-type policy values | Not defined in any spec file in the repo | Owner decision |
| Persisting the fallback record | Needs a migration | Backend |

## Decisions made (and whether delegated)

- After a timeout with no job found, do not fall back. Resubmit with the same key, or stop as `outcome_unknown`. Reason: a fallback could charge a second provider for a job the first one created. Not delegated; confirm.
- Extra cost is reserved once per fallback provider before its first submit. Conservative: a failed submit still counts. Not delegated; confirm.

## Next step

- Owner decision on the job-level failure trigger and the per-task-type policy values. Then persist the fallback record (migration) in a later task.
