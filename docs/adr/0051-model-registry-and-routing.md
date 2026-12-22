# ADR 0051: Model Registry and Routing

## Status

Accepted. This is a recommended default. The owner has not yet confirmed it.

## Context

EP-0402 (build guide around line 288) asks for a registry of providers and models and routing by task, quality, latency, availability, price, user preference and provider restriction. Every generation must record the provider and model used, and every routing decision must log its reason. EP-0401 (ADR 0050) defines capability provenance, so routing must respect it.

## Input validation

Registry entries and task limits must be finite and in range. NaN or negative values throw instead of silently bypassing budget or latency limits. Comparisons fail closed.

A cost of `price * units` that overflows to `Infinity` is rejected as `over_budget` before scoring, so it cannot turn scores into NaN. Ties compare by UTF-16 code unit (`compareCodeUnits`), not `localeCompare`, so ordering does not depend on the host locale.

The adapter contract requires `submit` to return the same `jobId` for a repeated `idempotencyKey`. A retry therefore never creates a second job or charge. The fake adapter and the shared contract suite both enforce this.

## Decision

- **Pure module.** `apps/api/src/providers/routing.ts` has no I/O. It takes a registry array and a task and returns a `RoutingDecision`. Persistence and logging belong to the caller.
- **Hard filters first.** A candidate is rejected with a named reason, in this order: `status_not_active`, `provider_excluded`, `region_not_allowed`, `missing_capability`, `capability_not_verified`, `over_budget`, `over_latency`, `availability_too_low`.
- **Provenance.** Only `documented` or `benchmarked` capabilities pass. `test_double` never routes, so the fake adapter cannot be chosen in production routing. The primary `capability` and every entry in `requiredCapabilities` must pass this check.
- **Region.** When a task names a `region`, a model must list it in `regions`. A model with no `regions` data fails closed.
- **Policy version.** A task may carry a `policyVersion`. An empty string throws. The decision echoes it (or `null`), so identical inputs can be replayed under the same policy.
- **Weighted score, not cheapest-only.** Among eligible models the score is quality 0.4, cost 0.3, latency 0.2, availability 0.1, plus a 0.05 bonus for a user-preferred provider. Cost and latency are normalized against the eligible set. This lets a higher-quality model beat a cheaper one.
- **Deterministic ties.** Equal scores sort by `providerId/modelId`. Each eligible candidate carries a `breakdown` (quality, cost, latency, availability, preference) whose parts sum to its score.
- **Every candidate is returned.** `candidates` lists each model as either rejected with a reason or eligible with its score and estimated cost, so the routing log can explain the choice.
- **Price versions.** Each entry carries `priceVersion`, and the chosen decision returns it, so usage records (EP-0405) can cite the price in effect.

## Deferred

- Persisting registry entries and routing logs (database migration, a later task).
- Fallback chains and idempotent re-routing (EP-0414).
- Scene classification and capability registry from real provider data (EP-0410 to EP-0412).
- Weights are fixed defaults. They are not yet tuned from benchmarks or owner preference.

## Consequences

- Routing is fully unit-testable with no network.
- Adding a model only needs a registry entry with verified capabilities. Unverified claims can be listed but never route.
