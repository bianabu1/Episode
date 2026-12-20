# ADR 0047: Character Profiles

## Status

Accepted. This is a recommended default. The owner has not yet confirmed it.

## Context

EP-0320 (build guide line 1227) adds persistent character profiles for later scenes. Each profile has an ID, name, references, appearance, outfits, related assets, series, and version history. Its acceptance criteria are:

- A scene records the profile version it used.
- No provider is assumed to behave like another. Reference passing is adapter-specific and follows documented capabilities.

## Decision

- **Core needs no provider.** Profiles, versions, and scene uses are stored in the database. Nothing is sent to a third party, so EP-0319's provider-terms gate does not apply.
- **Versioning is append-only.** Each change creates a new `character_profile_versions` row with a unique `(profile_id, version)`. `add_character_profile_version` takes `expected_version` and returns P0409 (HTTP 409 `version_conflict`) when it is stale.
- **Scene uses record the version.** `record_character_use` stores the `(profile_id, version)` pair in `character_profile_uses` through a composite FK. A later version does not change what an earlier scene used.
- **References are assets in the org.** `reference_asset_ids` is limited to 20 entries. `assert_character_references` requires each one to be an active image in the same organization. Non-image, archived, and foreign references return 422.
- **Read gate.** Reads use the agency read gate, so client viewers get 404 and non-members get 404. Writes use the write gate, so non-members and non-writers get 403.
- **Deferred: adapter-specific reference passing.** Passing profile references to an image or video provider depends on each provider's documented capability. No provider row is in `docs/integrations/PROVIDER_INTEGRATION_MATRIX.md` yet, so this part is deferred to EP-0321 and needs the matrix first.

## Consequences

- Profile history is kept, and a scene can be traced to the exact version it used.
- Client viewers cannot read profiles. Owner review is needed if that should change.
- Tests run as superuser on PGlite, so RLS and grants are not exercised. This is the same gap as earlier phases.
