# ADR 0028: Brand Brain versioning, provenance and server-side attribution

## Status

Accepted under delegation (owner approved proceeding with recommended defaults).

## Context

EP-0304 stores the brand profile that every agent reads. Blueprint Part 9 requires that each fact says whether it is verified by a person or inferred by a model, and that changes are auditable. An independent security review found that a client could supply its own `verifiedBy` and `verifiedAt`, which would let an editor forge who verified a fact.

## Decision

- Facts are a discriminated union on `status` (`apps/api/src/brand/brand-brain.ts`). `verified` facts carry provenance (`source`, `capturedAt`). `inferred` facts carry the model and a confidence from 0 to 1. Unknown keys are rejected (`.strict()`).
- Each save writes a new immutable row to `brand_profile_versions` (migration `database/migrations/0007_brand_brain.sql`). Version numbers are `max + 1` per organization. The `UNIQUE(org_id, version)` constraint turns a racing write into a failure, not an overwrite.
- Attribution is server-side. `brand_profile_save` re-stamps every `verified` fact with `verifiedBy` set to the authenticated actor and `verifiedAt` set to the database clock. The stored body is the rebuilt value, never the client's raw body.
- Access is through `SECURITY DEFINER` functions that resolve the session by `token_hash` and check revocation and expiry. Editors are `organization_owner`, `organization_admin`, `creative_manager` and `marketing_manager`. Readers are every member except `client_viewer`. `brand_profile_editor`, `brand_profile_reader`, and the save and latest functions are revoked from PUBLIC. Only save and latest are granted to `episode_app`.
- Each save writes a `brand_profile.saved` audit row through `client_grant_audit`.

## Consequences

- Known limitation: a save re-stamps every verified fact to the saving editor, including facts the editor did not change. The recorded verifier therefore means "last saver", not "original verifier". Preserving the original attribution for unchanged facts is a follow-up decision for the owner.
- The brand table has RLS enabled but not forced. The table owner bypasses it, so the explicit `org_id` filters in the functions are the isolation control. Forcing RLS needs a change to the function owner and is tracked with EP-0204.
- Tests run on PGlite as superuser. Grants and RLS enforcement are checked by reading the migration and the `has_function_privilege` test, not by a real `episode_app` connection. This is verified again at EP-0204.
- The reader rule is a denylist (everything except `client_viewer`). A future role is readable by default. Flip it to an allowlist if that is not wanted.
