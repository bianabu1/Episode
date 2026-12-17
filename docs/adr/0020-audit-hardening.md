# ADR 0020 — Audit hardening (EP-0207)

Status: **Accepted (implementation in `database/migrations/0003_audit_hardening.sql`, pending independent retest).** Owner of the feature: episode-dev.

## Context

Audit entries are the evidence that tenant actions happened. They must not be editable or removable, even by someone who owns the table, and each entry should be traceable to the request that caused it.

## Decision

1. **Append-only at row and statement level.** A `BEFORE UPDATE OR DELETE` row trigger and a `BEFORE TRUNCATE` statement trigger on `audit_log` raise `audit_log is append-only`. RLS alone cannot stop a superuser or table owner, so the trigger is the control.
2. **Revoked mutation grants.** UPDATE, DELETE and TRUNCATE are revoked from PUBLIC and from both runtime roles.
3. **Correlation id.** `audit_log.correlation_id uuid NOT NULL DEFAULT gen_random_uuid()`. `audit_append` takes an optional fifth argument, and `recordAudit` in `packages/db` passes `correlationId` through. Entries from one request share the id.
4. **Shared trigger function.** `audit_log_block_mutation()` is reused by `platform_audit_log` (ADR 0021).

## Options considered

- **Hash chaining each row.** Deferred. It detects tampering but does not prevent it. The append-only trigger is the first step, and a chain can be added later without changing callers.
- **Ship audit rows to an external store only.** Deferred to the observability work in Phase 11.

## Consequences

- An organization cannot be deleted while it has audit rows, since the cascade would be an UPDATE or DELETE on `audit_log`. This is intended. Retention and deletion are a separate policy decision.
- Tests run as the PGlite superuser, so they verify the triggers directly. The REVOKE grants are verified by the existing least-privilege tests.
