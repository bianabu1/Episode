# ADR 0022 — Platform hardening after review (EP-0206 follow-up)

Status: **Accepted (implementation in `database/migrations/0005_platform_hardening.sql`, pending independent retest).** Owner of the feature: episode-dev.

## Context

An independent read-only review of EP-0206 (`redteam-ep0206`) found no CRITICAL or HIGH issues and seven MEDIUM or LOW findings, RT-0012 to RT-0018. Migration `0004` is not yet applied to a real database, but `0005` keeps the migration history append-only so the change stays safe to apply later.

## Decision

1. **Runtime revoke (RT-0012).** `platform_revoke_session(token_hash)` sets `revoked_at`, writes `platform.session_revoked`, and is granted only to `episode_auth`.
2. **Break-glass rate limit (RT-0013).** A break-glass request is refused (SQLSTATE 53400) when the identity already holds two break-glass grants on the same organization in the last 24 hours, or when the organization already has four in that window. The count and insert run under a transaction advisory lock keyed on the organization, so concurrent requests cannot both pass the count. This was found by the retest (RT-0013 was PARTIAL before the lock).
3. **Audited mint (RT-0015).** `platform_create_session` writes `platform.session_created`. Trust in `episode_auth` remains by design, and every mint is now recorded.
4. **Triggers always fire (RT-0014).** The audit triggers from ADR 0020 use `ENABLE ALWAYS`, so they still fire under `session_replication_role = replica`. Comments no longer claim more than the triggers enforce. Production must keep the table owner separate from runtime roles, because the owner can still run `ALTER TABLE` to drop a trigger.
5. **Tenant-visible reads (RT-0016).** Each `platform_view_organization` call writes a `client_grant_audit` row in the tenant log that names the platform identity. `platform_list_granted_organizations` is audited as `tenant.list` and is now a plpgsql function.
6. **Current-role check (RT-0018).** Views and lists re-check that the identity is active and holds a tenant-access role (`platform_owner`, `platform_administrator`, or `platform_support`) at call time. A demoted identity loses access before its grant expires.

## Deferred

- **RT-0013 customer notification.** The database writes the tenant audit row. Sending the notification belongs to the notification service, which is not built yet (EP-0208 and Phase 3).
- **RT-0017 audit action allowlist.** The allowed action names depend on the API's action list, so this waits for Phase 3.

## Consequences

- `platform_list_granted_organizations` is dropped and recreated with the same signature. Migration `0004` has not run on a real database, so this is safe.
- Every new `SECURITY DEFINER` function uses `public, pg_temp` in `SET search_path` (ADR 0018, RT-0010).
- The tests cover each fix: session audit, revoke, break-glass limits, the role re-check, tenant-side audit naming the identity, and triggers under replica mode.
