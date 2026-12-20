# ADR 0043: Asset Type Registry and Library Extension

## Status

Accepted. These are recommended defaults. The owner has not yet confirmed them. The thumbnail pipeline and the field catalogue are open for review.

## Context

EP-0317 (build guide line 1221) extends the asset library from EP-0307 (ADR 0033). Asset types must be data, not code. Acceptance: adding a new type needs only a registry row, validators, and a UI form definition, and each asset keeps one stable ID across versions.

## Decision

- **Asset types are a registry table** (`asset_types`, migration `0020_asset_type_registry.sql`). Each row has a key, label, category, and `fields` JSON. The table is global reference data with no RLS, and `episode_app` has SELECT only. The ten seeded types are character, outfit, location, object, style, scene_specific, background, brand, product, and other.
- **Field definitions drive validation and the UI form.** Each field has a `type` of text, number, boolean, or select, plus a `required` flag. `validateAssetMetadata` in `apps/api/src/assets/asset-types.ts` checks metadata against these definitions. Unknown keys are rejected, empty and null values count as missing, and metadata is capped at 4,096 bytes. Numbers must be 0 or have an absolute value between 1e-6 and 1e15, so their JSON text matches Postgres `jsonb` output and the byte check stays exact. A failure returns 422 `invalid_metadata`, and an unknown type returns 422 `unknown_asset_type`.
- **Assets carry `asset_type` and `metadata`.** The new `asset_type` column defaults to `other` and references the registry. The sniffed `kind` (image, video, document) stays separate from the registry type.
- **Versions keep one stable asset ID.** Nothing in this change creates a new asset ID for a new version.
- **Relationships and usage are separate tables** (`asset_relationships` and `asset_usage_events`). Both use ENABLE and FORCE RLS on `app.org_id`. Writes go through SECURITY DEFINER functions (`set_asset_relationship`, `record_asset_usage`) that call `campaign_role_can_write`. Reads go through `list_asset_relationships` and `list_asset_usage`, which require agency membership. A self-link raises 22023, and a missing asset raises P0002.
- **List filters** are `type`, `tag`, and `q`, applied in `list_assets`.
- **API surface:** `GET /asset-types`, `POST` and `GET` `.../relationships`, and `POST` and `GET` `.../usage`.

## Deferred

- Thumbnails. There is no image pipeline yet, so the field is not added. Revisit when the durable storage adapter is chosen (ADR 0033).
- Web UI form rendering from `fields`. The registry shape is ready for it, but no UI is built in this change.
- Owner-editable types. Types are seeded by migration only.

## Consequences

- A new type is one migration row. A type's `fields` shape must stay within the four supported field types, so a new field type needs a code change in `validateAssetMetadata`.
- Tests run as the PGlite superuser, so RLS and grants are not exercised. This is the known gap shared with earlier phases.
- Existing assets are backfilled to `other` by the column default.
