# ADR 0053: Usage and cost records

Status: Accepted (partial, EP-0405)

## Context

Every billable provider call costs money. Without a record written before the call, spend can happen with no trace, and retries can double-bill silently. Providers report actual cost only sometimes, so estimates and actuals must stay distinguishable.

## Decision

1. **Record before the call.** `runBillable` in `apps/api/src/providers/usage-records.ts` writes a `pending` record with the estimate before it invokes the operation. The operation cannot run without a record.
2. **Settle after the call.** On success the record is settled as `succeeded`. Any other error settles it as `failed`, or as `unknown` when the error is `UnknownProviderOutcomeError` (for example a timeout after submission). The original error is rethrown. If the provider succeeded but the success settlement is rejected (for example an invalid actual), the record is settled as `unknown`, never `failed`, because the call did run.
3. **Estimate and actual are separate.** `amountKind` is `actual` only when the provider reported an actual cost. Otherwise it stays `estimate`. `estimatedMicros` is never overwritten by an actual.
4. **Money in integers.** All amounts are integer micro-USD. Non-integer, negative, or unsafe values are rejected. Adjustments may be negative, but the net actual cost may not go below zero.
5. **Settle once.** A record can be settled only once. A second settlement throws.
6. **Retry cost.** `summarizeUsage` counts attempts after the first as retry cost, using the actual when known and the estimate otherwise. Estimated and actual totals are reported separately.

## Not built yet (deferred to the persistence layer)

- A durable `usage_records` table with RLS on `app.org_id`, plus a SECURITY DEFINER write path.
- Price version tables. The caller supplies `priceVersion` today.
- Reconciliation of `unknown` records against provider invoices.
- Credit-hold integration (EP-0404 finalize uses an actual cost that is not yet passed from here).

## Consequences

- A billable call without a usage record is impossible through `runBillable`. Callers that bypass it are a review concern until the adapter layer routes every call through it.
- Summaries never mix estimates into actual totals.
