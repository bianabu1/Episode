# ADR 0042: Trial, Plan Lifecycle and Import Tooling

## Status

Accepted. These are recommended defaults. The owner has not yet confirmed them. Trial length, the spend cap, plan keys, and payment-at-sign-up are open in blueprint §33.5 and §35.14.

## Context

EP-0316 (build guide line 1104) needs trial states with cost caps, conversion to a paid plan, plan changes, and import tooling. Acceptance: a trial cannot exceed its cap, and an import records provenance and ownership. Payment capture is not available: EP-0009 is blocked on provider credentials.

## Decision

- **Trial is created by a database trigger** on `organizations` (migration `0019_trial_plan_import.sql`). It starts a 14-day `trial` plan with a cap of 5,000,000 micros (USD 5), and a backfill covers existing organizations. Spend is recorded only through `record_trial_spend`, which is server-only.
- **The cap is enforced in the database.** `record_trial_spend` raises 53400 when the spend would exceed the cap, leaving `trial_used_micros` unchanged. A CHECK constraint also keeps used at or below cap. The API maps 53400 to 409 `cap_reached`. It raises 55000 once the trial has ended, and the API maps that to 409.
- **Plan keys are `solo`, `team`, and `agency`.** `trial` is the starting state and cannot be chosen by a plan change. Unknown keys are rejected with 22023.
- **Plan changes are owner-only.** `change_plan` raises 42501 for other roles and writes a `subscription.plan_changed` audit entry. Suspended or canceled subscriptions are read-only (55000 → 409).
- **Billing is gated by `BILLING_ENABLED`** (default false). With the flag off, `POST .../subscription/plan` returns 403 `billing_disabled`. Payment capture is deferred, so the flag stays off until EP-0009 is unblocked.
- **Subscription reads** are limited to owner, admin, and finance_manager. Other members get 404, and client viewers never see billing data.
- **Imports are recorded as provenance rows** in `client_imports`, written through `record_import`, which requires a campaign-writer role and an account that belongs to the org. Each import records:
  - source kind (`client_brief`, `asset_archive`, `brand_document`, `other`);
  - ownership basis (`owned`, `licensed`, `client_provided`). `unknown` is rejected, so every import has a declared basis;
  - rights holder and optional rights expiry. Expired rights are refused with 22023;
  - a provenance object capped at 4,096 bytes of JSON.
- **Import listing** requires agency membership, so client viewers get 404.
- **Imports are append-only**, matching the existing audit pattern. There is no update or delete function.

## Deferred

- Payment capture and provider webhooks (EP-0009, blocked on credentials).
- Web UI for billing and imports.
- Actual file ingestion. `record_import` records provenance only, and asset bytes still go through the EP-0307 asset library.
- Trial expiry as a scheduled job. The trial is treated as ended whenever `trial_ends_at` has passed.

## Consequences

- The trial cap is a hard database limit, so no route can bypass it. Usage metering must call `record_trial_spend` before work is done.
- Test runs use the PGlite superuser, so RLS and grants are not exercised by the tests. This is the same known gap as earlier phases.
- The 14-day length, USD 5 cap, and plan keys are placeholders until the owner confirms them. Changing them later needs a new migration.
