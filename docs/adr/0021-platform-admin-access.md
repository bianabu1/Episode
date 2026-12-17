# ADR 0021 — Platform Admin access model (EP-0206)

Status: **Accepted (implementation in `database/migrations/0004_platform_admin.sql`, pending independent retest).** Owner of the feature: episode-dev.

## Context

Episode staff need to help customers, but staff access to tenant data is the highest-risk path in the system. Blueprint Part 26.3 defines seven platform roles, and Part 26.4 requires tenant isolation to hold for staff too.

## Decision

1. **Separate identity domain.** `platform_identities` (seven roles, including `platform_agent`) and `platform_sessions` are distinct from customer `users` and `sessions`. A customer token matches no platform session, so `platform_resolve_session` returns no row for it.
2. **Short platform sessions.** `platform_create_session` refuses expiry beyond 12 hours. It is callable only by `episode_auth`, after credentials and MFA are checked outside the database.
3. **Tenant access needs a grant.** `support_access_grants` covers one organization and one identity, with an expiry. Customer-approved grants come from the organization owner (`customer_grant_support_access`), last at most 72 hours, and go only to `platform_support` or `platform_administrator`. Agent, finance and engineering roles are refused.
4. **Customer revoke is immediate.** `customer_revoke_support_access` sets `revoked_at`. Expiry needs no action, since every check reads the database clock.
5. **Break-glass.** Only `platform_owner` or `platform_administrator` can request it. It needs a re-authentication in the last five minutes and a reason of at least 10 characters. The grant lasts one hour. It is recorded in `platform_audit_log` and in the tenant `audit_log`, which has no user actor (`actor_user_id` is nullable).
6. **Audited reads.** `platform_view_organization` checks the grant, then writes a `tenant.read` entry to `platform_audit_log` in the same transaction. A failed check writes nothing.
7. **Scoped listing.** `platform_list_granted_organizations` lists only tenants with a live grant. Staff cannot browse the customer base.
8. **Append-only platform audit.** `platform_audit_log` reuses the ADR 0020 triggers.
9. **Function-only access.** Platform tables have no grants for runtime roles. Definer functions use `public, pg_temp` (RT-0010), and are revoked from PUBLIC.

## Options considered

- **One users table with a platform flag.** Rejected. A bug in a customer check would then grant staff access by default, and the staff audit trail would be mixed with customer data.
- **Standing staff access without a grant.** Rejected. It contradicts the customer approval model in Part 26.4.

## Consequences

- `platform_resolve_session` is granted to `episode_app`. That is safe because it only reads platform tables and returns nothing for customer tokens. The tests check this.
- The tenant read path works for the PGlite superuser. Real-Postgres FORCE RLS behavior is verified under EP-0204, as for ADR 0016.
- Platform MFA and credential checks happen in the auth service (Phase 3+). The database only trusts a token hash that a login-only role created.
