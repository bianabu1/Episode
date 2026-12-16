# ADR 0010: Failure-cost policy for billable AI operations

Status: **Accepted under the owner's delegation** ("do the recommendation thing you think better"). Owner: bburish. Approver: bburish (delegated). Revisit before the billing phase. Numeric limits are defaults, not commitments.

## Context

Blueprint Part 35 requires estimate, check, approve, then run, with deterministic budget enforcement and immutable cost records. It also requires a failure-cost policy matrix, which has not been decided.

## Decision

| Outcome of a billable operation | Customer charge | Internal record |
|---|---|---|
| Usable output delivered | Reserved amount finalized to actual cost, capped at the reservation | Provider usage, rate-card version, actual cost |
| Provider failure before output (error, timeout, empty result) | Released. No charge. | Failure, error code, provider cost if any |
| Output produced but fails the automated quality gate | Released. No charge. | Findings attached |
| Output produced, passes gates, customer cancels before delivery | Finalized to actual cost | Cancellation record |
| Quality-regeneration loop | Each attempt reserved separately. Max 3 attempts per deliverable (Part 29.7), then escalate. | Attempt count |

Other defaults:
- Reservations expire after 15 minutes if the job does not finish. Expired reservations release automatically.
- Retries of the same provider call reuse the job's idempotency key and do not create a second charge.
- Platform absorbs provider cost for failed attempts. It is recorded as a platform cost, not a customer charge.

## Consequences

- Billing code can be tested against this table before any real provider is connected.
- Any change to the table needs a superseding ADR.
