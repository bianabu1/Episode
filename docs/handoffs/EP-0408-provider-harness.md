# Handoff: EP-0408 provider harness (no live run yet)

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0408 (blocked)
Branch / commit: feature/EP-0413-routing-engine / see git log for this commit

## Done

- `apps/api/src/providers/anthropic-adapter.ts`: adapter behind the EP-0401 contract. Reads the key from the caller (never from source). `submit` is idempotent by key. Errors map to the contract's classes: 429 to `rate_limited` with retry-after, 401 and 403 to `auth` (the key is never echoed), 5xx to `unavailable`, timeout to `timeout` with `reconcile_first`. Cost comes from a caller-supplied price, not a hard-coded one.
- `apps/api/test/anthropic-adapter.test.ts`: 7 offline tests with a fake fetch. They prove request shape, idempotency, empty-prompt refusal and error mapping. They do not verify the live provider.
- `apps/api/test/live/anthropic.live.test.ts`: one real sandbox call. It is skipped unless `ANTHROPIC_API_KEY`, `EPISODE_ANTHROPIC_MODEL` and `EPISODE_ANTHROPIC_PRICE_CENTS_PER_OUTPUT_TOKEN` are set.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Offline adapter tests | 7 of 7 pass | `npx vitest run apps/api/test/anthropic-adapter.test.ts` |
| Live sandbox run | Skipped (no key). Not verification | `apps/api/test/live/anthropic.live.test.ts` |
| API typecheck | Pass | `npm run typecheck -w @episode/api` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Live sandbox run and the evidence it produces (usage, cost, logs, metrics) | Needs a sandbox API key and a price for the chosen model | Owner |
| Choice of model and the price version | Not decided. Prices are unverified (EP-0412) | Owner |
| Capability provenance | `text_generation` is marked `documented` from the public API docs, but EP-0412 has not confirmed it. The adapter is not registered in routing, so routing cannot choose it | Owner or EP-0412 |
| Logs and metrics for jobs | Not wired | EP-0408 follow-up |

## Next step

- Owner sets the three environment variables and runs `npx vitest run apps/api/test/live/anthropic.live.test.ts`. Keep the result as evidence, then close EP-0408.
