# ADR 0004 — Authentication provider

Status: **Accepted** under the owner's delegation ("do the recommendation"). Owner: bburish. Approver: bburish (delegated). Review trigger: before any production launch, or when a managed provider account exists.

## Context

Customer and platform identities must be separated. Platform Admin requires stronger controls than customer workspaces. No managed identity provider account or credentials exist yet, so the choice cannot be tested end to end today.

## Options

1. Managed identity provider (for example, Identity Platform on GCP or Auth0).
2. Self-hosted authentication inside the modular monolith.

## Decision

Option 2 for now: self-hosted authentication in `packages/auth`, with scrypt password hashing (N=16384, r=8, p=1), 32-byte opaque session tokens stored only as SHA-256 hashes, and session expiry and revocation. Callers use the functions in `packages/auth` and never touch the storage directly, so a managed provider can replace it later without changing callers.

## Consequences

- The application stores password hashes. This is accepted because it can be tested offline and needs no external account.
- Platform Admin uses a separate realm in a later phase (blueprint section 26.3) and must not share sessions with customer workspaces.
- Migrating to a managed provider is a separate ADR, and it needs a password-migration plan.
