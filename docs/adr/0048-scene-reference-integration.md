# ADR 0048: Scene Reference Integration

## Status

Accepted. This is a recommended default. The owner has not yet confirmed it.

## Context

EP-0321 (build guide line 1229) lets a scene use character, environment, object, style, and scene-specific references. Its acceptance criteria are:

- Reference conflicts are visible to the customer before generation.
- Overwriting a reference list is protected from stale edits.
- Required references that cannot be used block generation.
- Provider limits are applied with a documented rule.

## Decision

- **Roles and tiers.** A reference has one role: `character`, `environment`, `object`, `style`, or `scene_specific`. Priority tiers are: required `scene_specific` (1), required `character` (2), required `environment` or `object` (3), required `style` (4), optional references (5).
- **Overwrite protection.** `set_scene_references` takes `expected_version` and returns P0409 (HTTP 409 `version_conflict`) when stale. `references_version` increments on each successful replacement.
- **Availability.** Each asset reference counts as available only when the asset is active, its kind is image, and its current version has `scan_status = 'clean'`. Profile references are available when the profile version exists.
- **Conflicts.** Two or more references with the same `(role, slot)` form a group. If one is marked `override`, it wins and the rest are dropped. Otherwise all are sent to the customer as `needs_customer_choice`.
- **Blocking.** An unavailable required reference blocks resolution. An unavailable optional reference is dropped.
- **Provider limit.** Sending is ordered by tier, then by position. If required references exceed the provider limit, resolution is blocked. Otherwise optional references are dropped from the end until the limit is met.
- **Status.** `blocked` if any block exists, otherwise `needs_customer_choice` if any conflict exists, otherwise `ready`. `order` lists the positions to send, and is filled only when `ready`.
- **Records.** Each resolution is stored in `reference_resolutions` with the `references_version`, the decisions, and the `order_sent`.
- **Deferred: provider-specific passing.** Adapter-specific reference passing and series-level style inheritance are deferred until a provider's documented capability is verified (see ADR 0046).

## Notes on this migration

- `0023_scene_references.sql` was first written with an asset scan check on `assets.scan_status`. That column does not exist. Scan status is on `asset_versions`, so both checks now join the current version. The migration has not been released, so it was corrected in place.
- `position` is a reserved word in PostgreSQL. It is quoted in the `RETURNS TABLE` clause.

## Consequences

- Customers see conflicts before any provider call.
- A stale reference list cannot silently overwrite a newer one.
- Tests run as superuser on PGlite, so RLS and grants are not exercised. This is the same gap as earlier phases.
