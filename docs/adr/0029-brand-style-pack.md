# ADR 0029: Brand Style Pack delivery and asset pinning

## Status

Accepted under delegation (owner approved proceeding with recommended defaults).

## Context

EP-0304a requires that the brand style pack reaches agents by reference, that AI-extracted style values stay marked as inferences until a person verifies them, and that updating the pack never changes assets already approved against an earlier version (build guide line 242).

## Decision

- Style facets are top-level keys in the Brand Brain profile: `palette`, `typography`, `logoRules`, `artDirection`, `motionPrinciples`, `audioIdentity`. Each is a `factSchema` value, so it is `verified` or `inferred` like every other fact. No new migration is needed: the existing save function stamps only top-level keys, so nested facets would allow a forged `verifiedBy`.
- Agents receive a reference, `{ brandVersion, contentHash }`, never a copy of the pack.
- The content hash is SHA-256 over canonical (sorted-key) JSON of each style facet's `status`, `value` and `provenance`. Verifier stamps (`verifiedBy`, `verifiedAt`) are excluded because the database writes them on save and they must not change pack identity. A verified → inferred change still changes the hash. Messaging edits do not change it.
- An approved asset stores a frozen pin, the reference it was approved against. `assetStylePinStatus` reports `current` or `superseded`. A superseded pin is advisory: the asset is never modified.
- Palette colours must be `#RRGGBB`. Typography and logo rules are strict objects. Unknown keys are rejected.

## Consequences

- Only the reference and pin logic exist. Enforcement at asset-approval time comes with the asset pipeline (EP-0307 onward).
- Re-verifying a fact with the same value keeps its original verifier (ADR 0028), so the hash does not change on re-verification alone.
- The pack identity ignores who verified a facet. Two organisations' packs with identical content hash the same, which is safe because the hash is scoped to one organisation's brand row.
