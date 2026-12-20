# ADR 0038: Settings

## Status

Accepted. These are recommended defaults. The owner has not yet confirmed them.

## Context

EP-0312 gives organization administrators a place to set the organization profile, revoke member sessions, and record data requests. The build guide requires that credential and session revocation take effect immediately and create audit events, and that secrets never appear after creation.

## Decision

- **First slice.** Organization settings (time zone, date format, default content language), per-member session revocation, and data request records. Notification preferences already exist (ADR 0036) and are reused, not duplicated.
- **Who can write settings.** Agency roles only, through the same `campaign_actor` check as earlier phases. Client viewers get 404 on read (ADR 0032).
- **Validation.** Time zones are checked against `pg_timezone_names`. Date formats are restricted to a fixed list.
- **Session revocation.** Owners and admins may revoke any non-owner member's sessions. An admin cannot touch an owner. Members may revoke their own sessions. Each revocation writes an `audit_log` entry from the SECURITY DEFINER function.
- **Revocation is global to the user, so it is limited to single-org members.** `sessions` has no org column, so revoking a session signs the user out everywhere. An owner or admin may therefore revoke another member only when that user has no membership in any other organization. Otherwise the call returns 403. The cross-organization check runs under row-level security, which hides other organizations' memberships from a non-bypass role. The function therefore fails closed (42501, returned as 403) for cross-member revocation unless its owner is a superuser or has `BYPASSRLS`. Self-revocation is unaffected. Deployment (EP-0204) must make the function owner a superuser or `BYPASSRLS` role, or admin-initiated cross-member revocation stays disabled. Per-organization scoping would need a schema change.
- **Session listing exposes no token hashes.** Per-session listing is deferred.
- **Data requests are recorded only.** `export` and `deletion` requests are stored with status `pending` and are never executed. Retention policy is undecided and deferred.

## Consequences

- Migration `0016_settings.sql` adds `organization_settings` and `data_requests` with FORCE RLS, five SECURITY DEFINER functions, and grants limited to `episode_app`.
- Routes: `GET` and `PUT /organizations/:orgId/settings`, `POST /organizations/:orgId/members/:userId/sessions/revoke`, and `GET` and `POST /organizations/:orgId/data-requests`.
- The BFF allowlist gains these paths and PUT. DELETE stays refused.
- Tests run as the PGlite superuser, so RLS and grants are not exercised end to end, as with earlier phases.
