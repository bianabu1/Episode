# ADR 0018 — Low-severity Red Team fixes and the RT-0007 exception

Status: **Accepted by the owner (bburish).** Owner of the findings: episode-dev. Review trigger: EP-0204, when the runtime connects to a real Postgres.

## Context

After the RT-0007 retest failed, the owner made two decisions through `ask_user`:

- **RT-0007 (HIGH): option B.** Accept it as an exception until EP-0204 provides a real database, then verify it there.
- **RT-0005, RT-0006, RT-0009 (MEDIUM and LOW): fix now.**

Findings:

- **RT-0005 (MEDIUM).** `episode_app` could `SELECT id FROM users` and `INSERT` into `users`. That let it enumerate which user ids and emails exist.
- **RT-0006 (LOW).** Several SECURITY DEFINER functions took a caller-supplied `p_now`. A caller could move the expiry clock backwards or forwards.
- **RT-0009 (LOW).** The `organizations` SELECT policy allowed any org to be read, not just the active one.

## Decision

1. **RT-0005.** `episode_app` no longer has `INSERT` on `users` or `SELECT (id)` on `users`. Registration goes through `auth_register_user(p_email, p_password_hash)`, a SECURITY DEFINER function granted only to `episode_auth`.
2. **RT-0006.** `p_now` was removed from `auth_resolve_session`, `auth_revoke_session`, `auth_list_memberships`, and `audit_append`. They use `now()`. `createSession` and `login` still take a time, because they set the expiry. Their stored value is written by the login role.
3. **RT-0009.** `organizations_select` now uses `id = NULLIF(current_setting('app.org_id', true), '')::uuid`. With no org context, nothing is visible.
4. **RT-0007 exception.** Recorded in [findings.json](../redteam/findings.json):
   - `approver`: bburish (not the owner, as the gate requires)
   - `expires`: 2027-02-15 (60 days)
   - The gate blocks again after that date, unless EP-0204 has closed the finding.

## Options considered

- **Keep the signatures and validate `p_now` in SQL.** Rejected. Any clock value the caller supplies is still a trust boundary.
- **Make RT-0007 a hard block until EP-0204 (the gate's default).** Rejected by the owner. PGlite's superuser behavior can't be fixed in-process.

## Consequences

- **Org creation.** `episode_app` can no longer `INSERT ... RETURNING` into `organizations`, because the new row is not visible under the caller's `app.org_id`. A SECURITY DEFINER `create_organization` function is needed before the API can create organizations. Tracked as a follow-up.
- **Residual enumeration (RT-0005).** The duplicate-email error from `auth_register_user` and the foreign-key error from `invite_member` still reveal whether an email or a user id exists. The application must return generic messages on these paths. Tracked for the API layer.
- **Migration 0001 edited in place.** This is safe only because it has not run on real Postgres. Once it runs, any change needs a new migration file.
- **RT-0009 residual (owner decision needed).** The policy checks only the active `app.org_id`, not membership. A caller who can set `app.org_id` to another org's id can read that org's name and slug. This is the same class as RT-0004. It is acceptable only if org names and slugs are public. The owner must confirm this. If not, scope the SELECT policy to the caller's memberships.
- **RT-0007 stays open.** The exception expires on 2027-02-15. Before that date, EP-0204 must verify the role setup on real Postgres and `assertLeastPrivilegeConnection` must be called from API startup.
