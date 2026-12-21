# ADR 0050: Provider Adapter Contract

## Status

Accepted. This is a recommended default. The owner has not yet confirmed it.

## Context

EP-0401 (build guide around line 286) asks for a provider adapter contract with a deterministic fake adapter and a shared contract suite. No provider is verified yet (ADR 0046 and `docs/integrations/PROVIDER_INTEGRATION_MATRIX.md`), so the contract must be designed without any vendor SDK.

## Decision

- **Port.** `ProviderAdapter` in `apps/api/src/providers/adapter-contract.ts` exposes `identity`, `capabilities`, `validate`, `submit`, `status`, `result`, `cancel`, `usage`, `estimateCost`, and `mapError`. Routing, cost, and retry code depend only on this port.
- **Error taxonomy.** `AdapterError` has a `kind` and a `retry` class: `retryable`, `retry_after`, `terminal`, or `reconcile_first`. A timeout or unknown error is `reconcile_first`, so the job is looked up before any retry. This prevents duplicate output and double charges.
- **Capability provenance.** Each capability is `documented`, `benchmarked`, or `test_double`. A mandatory requirement matches only `documented` or `benchmarked` (blueprint Part 12 and the Phase 4 rules in the build guide).
- **Idempotency key.** Every `GenerationRequest` carries an `idempotencyKey`, so the caller can deduplicate submissions.
- **Fake adapter.** `createFakeProviderAdapter` in `apps/api/src/providers/fake-adapter.ts` is in-memory and deterministic. Its identity has `testDouble: true`, and its capabilities use provenance `test_double`, so it can never satisfy a mandatory production requirement.
- **Shared suite.** `apps/api/test/provider-adapter-contract.test.ts` exports `runProviderAdapterContract`. Every real adapter must run the same cases.

## Deferred

- Routing, scoring, and the capability registry (EP-0410 to EP-0412).
- Credit reservation and usage ledgers (EP-0404, EP-0405).
- Any real provider (EP-0408). This is blocked on the owner's provider choice and credentials (EP-0009).

## Consequences

- No vendor SDK is added. The fake adapter runs in CI with no network.
- Tests run on the fake adapter only and prove the contract, not any provider's behavior.
