# ADR 0056: Cost event model and price versions

Status: Accepted (partial, EP-0409)

## Context

EP-0405 records usage with estimated and actual micro-USD amounts. EP-0409 extends it so that every costly operation can be traced: the credit hold it drew from, the retry index, the outcome, how the amount was attributed, the currency, and the exchange-rate date. Credit holds (EP-0404) are denominated in USD cents, while usage is in integer micro-USD, so the two units must not be mixed silently.

## Decision

1. **Link each cost record to its credit hold by id.** `UsageRequest.creditHoldId` is required and non-empty. The usage module does not convert amounts into cents and does not decide whether a hold covers the amount. The hold port remains the only authority for reservation and finalization. Enforcement against the hold is deferred to the cost estimator and the job lifecycle (EP-0410, EP-0414).
2. **Retry index is `attempt`.** The existing `attempt` field is the retry index, so no new field was added.
3. **Attribution is explicit.** Each record carries `attributionMethod`: `provider_reported` when `actualMicros` is supplied at settlement, otherwise `estimated`. Summaries still never add estimates to actual totals.
4. **Currency and exchange-rate date.** Currency is fixed to `USD`. `exchangeRateDate` is optional, must be a real calendar date in `YYYY-MM-DD` form (for example, `2025-02-31` is rejected), and is stored as `null` when not supplied.
5. **Safe-integer money totals.** Derived totals (settlement net, summary sums) must stay within `Number.isSafeInteger`. Overflow throws `RangeError` instead of losing precision.
5. **Price version is caller-supplied.** `priceVersion` is still provided by the caller. Price version tables are not built yet.

## Not built yet

- Durable `usage_records` table with RLS on `app.org_id`, and a migration. The in-memory port is the only implementation.
- Price version table and a source of truth for prices.
- Currency conversion. Only USD is accepted.
- Reconciliation of `unknown` records and the hold-to-usage check against the hold port.
- Unit conversion between USD cents (holds) and micro-USD (usage). The current decision is reference-only.

## Consequences

- A cost record cannot be written without a credit hold id.
- Records written before settlement keep `estimated` attribution. A record that settles with a provider-reported amount is marked `provider_reported`.
- Downstream code must convert units explicitly if it compares a hold with a usage total.
