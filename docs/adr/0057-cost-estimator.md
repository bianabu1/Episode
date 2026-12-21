# ADR 0057: Cost estimator and estimate accuracy log

Status: Accepted (partial, EP-0410)

## Context

Spec §23.4 requires a pre-run cost estimate with a low, expected, and high range, a confidence value, and a record of how close each estimate was to the actual cost. The estimate must work before any history exists, so it needs a caller-supplied fallback. Money stays in integer micro-USD, matching EP-0405 and EP-0409.

## Decision

1. **Estimate = base × multipliers.** `base = ceil(quantity × unitPriceMicros)`. Rounding up means an estimate never undercounts a fractional unit.
2. **Expected = base × (1 + retryRate).** The retry rate is `retries / attempts` from observed history. Without history it comes from the fallback.
3. **High = base × (1 + retryRate + failureRate).** The high bound adds the failure rate on top of the retry rate. A failed attempt can still consume its full cost, so this bound is a conservative ceiling, not a statistical percentile.
4. **Confidence = attempts / (attempts + 20).** Confidence rises smoothly with history and is exactly 0 with none. The constant 20 is a judgement call. It is not confirmed by spec §23.4 and can be tuned once real data exists.
5. **Basis is explicit.** The result reports `history` or `fallback`, so callers can show where the numbers came from.
6. **Accuracy log is per key.** Keys are `[provider, model, contentType]`. `summarize` returns the sample count, mean signed error (bias), and mean absolute percentage error. MAPE is `null` when every estimate was zero, so a divide-by-zero never reports a fake accuracy.
7. **Validation fails loudly.** Non-finite or negative values, rates outside 0–1, retries or failures above attempts, and unsafe integers throw `RangeError`.

## Review fixes

- A rejected accuracy sample (for example a fractional actual) no longer changes `samples` or the running sums. `record` computes the next state and writes it only after every check passes. A regression test covers this.
- The per-key accuracy `entries` map is unbounded. Nothing calls it yet. A key allowlist or a cap is required before it is wired to a request path. Tracked as a LOW follow-up.

## Not built yet

- Reservation percentile, failure-cost matrix, expensive-task thresholds, and re-forecast tolerance (spec §23.5 owner decisions).
- Margin floor and trial caps per plan.
- Durable accuracy log. The current log is in memory only.
- Enforcement of the estimate against the credit hold. This is deferred to EP-0414 with the `creditHoldId` ownership check from ADR 0056.

## Consequences

- With no history, the estimate is the fallback, the confidence is 0, and the range is still well formed.
- Changing the confidence constant or the high-bound formula changes user-visible ranges. Treat either change as a new decision.
