# ADR 0005: Organization role permission matrix

Status: **Accepted** with the recommended defaults below, under the owner's delegation ("do the recommendation"). Owner: bburish. Approver: bburish (delegated). Review before Phase 4 (finance) and before any client-facing role is exposed.

## Context

Blueprint section 3.2 names the organization roles (Organization Owner, Organization Admin, Creative Manager, Marketing Manager, Team Leader, Team Member, Finance Manager, Client Viewer). It requires granular permissions enforced server-side. It does not define what each role may do.

## Decision (proposed)

- Roles and permissions live in `packages/permissions/src/index.ts` as data (`ROLE_PERMISSIONS`). Enforcement logic is separate and does not change when the matrix changes.
- Enforcement fails closed: a missing membership, a mismatched organization, or an unknown role is always denied.
- Platform roles (blueprint section 26.3) are out of scope for this ADR and need their own decision.

## Decisions taken under delegation

- Each role's permissions follow the matrix in `packages/permissions` (accepted as written).
- `finance.write` is held by Organization Owner and Finance Manager. Organization Admin is excluded, so the owner keeps final control over money.
- Client Viewer is read-only on content and has no access to members, finance, or audit.

## Consequences

Tests in `packages/permissions/test/` lock the current matrix. Changing a role means changing those tests in the same change, which keeps the review explicit.
