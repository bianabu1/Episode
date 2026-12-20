# ADR 0044: Upload Duplicate Warning and Archive

## Status

Accepted. These are recommended defaults. The owner has not yet confirmed them.

## Context

EP-0318 (build guide line 1223) covers the upload experience. The server-side parts are the duplicate warning, replace-as-new-version, and archive instead of delete for assets used by approved episodes. Acceptance: a failed file can be retried alone, and invalid, corrupted, or oversized files get clear messages.

## Decision

- **Duplicate warning is a read check, never a block.** `GET /organizations/:orgId/assets/duplicates?sha256=` returns up to 20 assets whose version hashes match. The client computes the SHA-256 before upload. The `find_assets_by_sha256` function (migration `0021_asset_duplicates_and_archive.sql`) uses the agency read guard, so a caller outside the org gets 404 and no matches. A malformed hash gets 400.
- **Replace is a new version.** Existing behavior from EP-0307 (`add_asset_version`). The asset ID does not change.
- **Archive replaces delete.** `POST .../assets/:assetId/archive` calls `archive_asset`, which sets `status = 'archived'`. It is idempotent, and it needs the write guard, so viewers get 403. Archived assets stay downloadable and keep their version history, so episodes that already used them remain valid. There is no delete endpoint.
- **Retry, multi-file, drag and drop, per-file progress, and preview are client-side.** They use the existing single-file JSON upload, so each file can be retried alone. The web UI is not part of this ADR and is recorded as a gap.

## Deferred

- Web UI for multi-file upload, drag and drop, per-file progress, single-file retry, and preview.
- Hiding archived assets from default lists. Archived assets are currently still listed with status `archived`.
- Blocking archive when an asset is used by an approved episode. The current rule is that archive never removes data, so no block is needed for safety.

## Consequences

- Duplicate detection is advisory. Two users can still upload the same bytes, and the warning tells them.
- The duplicate lookup only sees versions in the caller's org. A cross-org duplicate is invisible by design.
- `archive_asset` and `find_assets_by_sha256` are `SECURITY DEFINER` functions. Their grants are REVOKEd from PUBLIC and granted only to `episode_app`.
