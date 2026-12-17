# ADR 0017 — Invitation consent and least-privilege connection check

Status: **Accepted under the owner's delegation.** Owner: bburish. Review trigger: before the API exposes member management, or before EP-0204 runs against a real Postgres.

## Context

Red Team findings RT-0007 (HIGH) and RT-0008 (HIGH):

- **RT-0008.** `set_membership_role` could add any user UUID to an org as a member without their consent. An owner could also add users who had never accepted anything.
- **RT-0007.** `RESET ROLE` returns to the login role. If the production login role is a superuser or has `BYPASSRLS`, the tenant transaction can escape row-level security. The severity depends on the production role, which is not known until EP-0204.

## Decision

1. **Membership needs consent.** `set_membership_role` now only changes the role of an existing member. For a non-member it raises `user must accept an invitation before a role can be set`.
2. **Invitations are a separate table.** `invitations` has primary key `(org_id, user_id)`, a seven-day expiry, and `accepted_at`. It has its own RLS policy, `invitations_tenant`.
3. **`invite_member(p_token_hash, p_now, p_org, p_user, p_role)`** is a SECURITY DEFINER function. The actor must be an owner or admin of `p_org`. Only an owner can invite an owner. It refuses users who are already members.
4. **`accept_invitation(p_token_hash, p_now, p_org)`** is token-bound. The invitee is the user behind the session. It creates the membership and marks the invitation accepted. An expired or missing invitation is refused.
5. **`auth_list_invitations(p_token_hash, p_now)`** lists only the caller's own pending invitations.
6. **`assertLeastPrivilegeConnection(client)`** in `packages/db/src/index.ts` checks `pg_roles` for the current role. It refuses superuser and `BYPASSRLS` roles. It is exported and tested, but it has no caller yet. Wire it into API startup when EP-0204 gives the API a real connection.

## Options considered

- **Invitation table and accept step (chosen).** The invitee must act, so the org cannot add members silently.
- **Email confirmation only.** Rejected for now: no mail provider exists yet (EP-0009).
- **Guard RT-0007 by refusing to start on a privileged role (chosen).** It catches a misconfigured production login role at startup.
- **Accept RT-0007 as an exception.** Rejected until the production role is known.

## Consequences

- `set_membership_role` no longer creates members. Callers must use `invite_member` and `accept_invitation`.
- The guard does not protect the test environment, because PGlite's default user is a superuser. Tests assert that a superuser is refused, and that the `episode_app` runtime role passes.
- RT-0007 stays open until the guard is wired into the runtime and a fresh agent retests it.
- Migration `0001` was edited in place. This is safe only because it has not run on real Postgres.
