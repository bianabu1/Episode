# ADR 0055: Async plumbing

Status: Accepted (partial, EP-0407)

## Context

Provider jobs finish asynchronously. Their completion arrives as webhooks, and work is handed to workers through a queue. Both paths can be retried or replayed, so a duplicate or forged event must not change job state twice or be trusted.

## Decision

1. **Verify before parsing.** `verifyWebhookSignature` checks an HMAC-SHA256 over `${timestampMs}.${body}`. The timestamp tolerance (5 minutes) is checked first. The comparison uses `timingSafeEqual`. Nothing in the body is read until the signature passes.
2. **Validate the event.** `parseJobEvent` requires `{id, jobId, to}`, and `to` must be a known job state.
3. **Idempotent apply.** `createWebhookReceiver.receive` applies a transition only if `canTransition` allows it. An event id is recorded as seen only after a successful apply, so a rejected event can be retried later.
4. **Bounded redelivery.** `createInMemoryQueue` moves a message to dead letters after `maxReceives` failed receives and calls `onDeadLetter` once. A throwing alert sink does not stop the drain. `drainQueue` acks on success and nacks with `handler_error:<ErrorName>`. Only the error name is recorded, so error messages do not leak into alerts.

## Not built yet

- Durable queue with a visibility timeout. Messages must leave only by ack or dead-letter, and a crashed worker's messages must be redelivered.
- Durable event dedupe. This needs a unique constraint on the event id in the database. The current dedupe is in memory and is lost on restart.
- Async receiver. `receive` is synchronous, so a database-backed store needs an async variant.
- Real alert channel. `onDeadLetter` is a hook only.
- Worker recovery procedure, required by the build guide.

## Consequences

- A forged or stale webhook is rejected before any state change.
- A replayed webhook produces one transition during a process lifetime. Across restarts, the database constraint from the next step is what guarantees this.
- A poisoned message stops consuming workers after a bounded number of receives and is visible to operators.
