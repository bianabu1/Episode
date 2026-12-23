# Handoff: Durable webhook event dedupe (G1)

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0407 (in_review); closes implementation of EP-0005 gap G1
Branch / commit: feature/EP-0413-routing-engine / see git log for the G1 commit

## Done

- `database/migrations/0024_webhook_event_dedupe.sql`: table `provider_webhook_events` (primary key on event id). `claim_webhook_event` and `release_webhook_event` are `SECURITY DEFINER` and granted to `episode_app`. The table has no direct grants, matching the other migrations.
- `apps/api/src/providers/webhooks.ts`: receiver takes an optional `EventClaimStore`. It claims the event before applying, releases the claim if the job is unknown or the transition is illegal, and is now `async`. The default is an in-memory store, so behaviour without a database is unchanged.
- `apps/api/src/providers/webhook-event-claims.ts`: Postgres adapter.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Webhook and queue tests | Pass | `npx vitest run apps/api/test/webhook-and-queue.test.ts` |
| Durable claim tests (PGlite, two instances, release) | Pass | `apps/api/test/webhook-event-claims.test.ts` |
| Migration applies | Pass (packages/db tests) | `npx vitest run packages/db/test` |
| API typecheck | Pass | `npm run typecheck -w @episode/api` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Wiring the receiver to an HTTP route | No webhook route exists yet in the API | Owner or EP-0407 follow-up |
| Retention of `provider_webhook_events` | No retention rule defined | Owner (data retention) |
| Concurrent duplicate during in-flight processing returns `duplicate` even if the first attempt later fails and releases | Accepted trade-off; the provider redelivers | Owner to confirm |
| Owner acceptance of G1 | Boundary review says owner approval is required before a gap is closed | Owner |

## Decisions made (and whether delegated)

- Used a `SECURITY DEFINER` function pair for the table, following the repo's grant convention (delegated by the existing pattern).
- Release-on-rejection keeps the existing rule that a rejected event is not marked seen.

## Next step

- Owner to accept G1. Then wire the receiver to a route with the Postgres claim store.
