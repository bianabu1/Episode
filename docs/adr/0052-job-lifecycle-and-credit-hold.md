# ADR 0052: Job lifecycle, retry policy, and credit hold port

Status: Accepted (partial, EP-0403 and EP-0404)

## Context

Generation jobs move through provider calls that can fail, time out, or finish after a worker dies. Money is reserved before a job starts and must be released or finalized exactly once. Retry decisions must follow the adapter error taxonomy (ADR 0050).

## Decision

1. **Pure state machine.** `apps/api/src/providers/job-lifecycle.ts` holds a `TRANSITIONS` table. `transition` throws `IllegalJobTransitionError` for any move not in the table. Terminal states have no outgoing transitions.
2. **Retry decision as a pure function.** `decideRetry(attempt, error, policy, random)` returns one of: give up (terminal error), give up (attempts exhausted), `reconcile_then_retry` (for `reconcile_first`, so the provider is asked for the existing job before resubmitting), or `retry` with full jitter. `retryAfterMs` acts as a floor on the delay. The random source is injected so tests are deterministic.
3. **Credit hold as a port.** `apps/api/src/providers/credit-hold.ts` defines `CreditHoldPort` with `reserve`, `finalize`, and `release`. `finalize` and `release` are bounded by the reserved amount. The in-memory implementation is for tests and development only.
4. **Fail-closed input validation.** `decideRetry` throws `RangeError` for a non-integer or NaN attempt, a `maxAttempts` that is not a positive integer, or non-finite or negative delays. NaN comparisons are always false, so accepting them would remove the attempts ceiling. Provider `retryAfterMs` values that are not finite and non-negative are ignored (treated as no floor). Finite values are capped at the timer limit `2^31 - 1` ms.

## Not built yet (deferred to the persistence layer)

- The persisted job runner that drives transitions from the database.
- Recovery when a worker dies mid-job (lease expiry and reclaim).
- Webhook and duplicate-delivery dedupe.
- A durable credit hold backed by Postgres with row-level locking.

These depend on the DB layer and the provider choice, so EP-0403 and EP-0404 are only partly complete.

## Consequences

- Lifecycle rules are testable without a database.
- Retry behavior is fixed by the table and policy, and cannot be changed by a provider response alone.
- Until the persisted runner exists, nothing in production drives these transitions.
