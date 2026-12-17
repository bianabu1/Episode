# ADR 0015 — Split the login database role from the runtime role

Status: **Accepted under the owner's delegation**, with the owner's choice of option A ("split DB roles") during Red Team remediation. Owner: bburish. Approver: bburish. Review trigger: before the first production deployment, or when a new login path is added.

## Context

The second independent Red Team retest of RT-0001 and RT-0003 (at commit `6c4e480`) found a path the first fix missed. The runtime role `episode_app` could still call `auth_create_session(victim, sha256(attacker token), expiry)` and then act as the victim. It could also call `auth_lookup_user`, which returns password hashes. The primary forgery was a CRITICAL chained finding.

Two smaller residuals were also open:

- `memberships_select` read the `app.user_id` setting. That setting is set by the caller and can be forged, so a caller could list any user's memberships.
- `withTenantContext` set `app.user_id`, which invited future code to trust it.

## Decision

1. **Two database roles.**
   - `episode_app` is the runtime role used by the API. It can resolve a session, revoke a session, list a session's memberships, and call `set_membership_role`.
   - `episode_auth` is a login-only role. It can call `auth_lookup_user` and `auth_create_session`, and nothing else. Ops grants it to the login service's database user. The runtime API never connects as it.
2. **Revoked from `episode_app`.** `EXECUTE` on `auth_lookup_user` and `auth_create_session`.
3. **`auth_list_memberships(p_token_hash, p_now)`.** A SECURITY DEFINER function that returns the org and role rows for the user behind a live session. It is token-bound, so forging the org context reveals nothing extra.
4. **`memberships_select` is scoped to `app.org_id` only.** The `app.user_id` clause is removed.
5. **`app.user_id` is removed from `withTenantContext`.** No policy or function reads it now. The acting user always comes from a session token hash.

## Options considered

- **A. Split database roles (chosen).** Removes the forgery primitive from the runtime role. It is enforced by the database, not by application code.
- **B. Keep one role and validate in the API.** Rejected: any SQL-capable path in the API could still mint sessions.
- **C. Make the login route use a separate service that holds the auth credentials.** Deferred. Option A gives the same isolation inside the database and can be moved to a separate service later without a schema change.

## Consequences

- Real deployments must grant `episode_auth` to a dedicated login database user and must not grant `episode_app` to the login service. This is an ops task tracked with EP-0204, because there is no `DATABASE_URL` yet.
- `packages/auth` `login` and `createSession` must run on a connection authenticated as `episode_auth`. The API session guard only needs `resolveSession`, which runs as `episode_app`.
- Tests run as the PGlite superuser, so they do not prove the role boundary on their own. The `db` tests run under `episode_app` and `episode_auth` through `SET LOCAL ROLE` and assert `permission denied`.
- The SECURITY DEFINER functions run as the migration owner. On real Postgres, the owner must not be a role that bypasses RLS, or the org-scoped policies stop protecting these paths. This is checked during EP-0204.
- The Red Team retest must be done by a fresh agent, as before, before RT-0001 and RT-0003 can close.
