# ADR 0016 — Token-bound tenant access for memberships and audit

Status: **Accepted under the owner's delegation**, with the owner's choice of option A during Red Team remediation (RT-0004). Owner: bburish. Approver: bburish. Review trigger: before any audit-viewing or member-list feature is added.

## Context

The third independent Red Team retest (at commit `fd2f323`) found RT-0004 (HIGH). The runtime role `episode_app` sets `app.org_id` itself, through `withTenantContext`. A team member of org B could set `app.org_id` to org A, then:

- read org A's memberships directly from `memberships`, and
- insert audit rows into org A with a victim's actor id.

RLS only isolates tenants when the org context is trusted. The runtime role can set that context, so the policies do not protect against a caller who chooses a different org.

## Decision

1. **No direct table access for `episode_app` on `memberships` or `audit_log`.** Both grants were removed. Every read and write goes through a SECURITY DEFINER function.
2. **`auth_list_memberships(p_token_hash, p_now)` for reads.** Returns the memberships of the user behind a live session. The caller filters by org in the application layer, so no forged org context can reveal another org's rows.
3. **`audit_append(p_token_hash, p_now, p_org, p_action, p_target)` for writes.** The actor is resolved from the live session. The function requires that the actor is a member of `p_org`, otherwise it raises `42501 not authorized to write audit entries`.
4. **`audit_append` takes the actor from the session token**, and `recordAudit` takes a token hash, not an actor id. The caller cannot supply the actor.
5. **`organizations` has no UPDATE or DELETE for `episode_app`.** The same forged `app.org_id` could rename or delete another tenant, and the delete cascaded to memberships and audit rows. No app path needs these grants.
6. **`set_membership_role` has a role ceiling.** Only an owner can assign the owner role or change an existing owner. An admin can manage other roles but cannot promote themselves to owner.

## Options considered

- **A. Token-bound SECURITY DEFINER functions (chosen).** The database enforces the actor and org binding, and the runtime role has no direct table grants on the tenant tables.
- **B. Validate `app.org_id` in the API against the session.** Rejected: any SQL-capable path in the API could still set the context and skip the check.
- **C. Give each tenant its own database role.** Rejected for now: it does not scale with the org count and needs ops work for each tenant.

## Consequences

- Future features that read the audit log or list members need their own token-bound functions, with the same session and membership checks. They cannot be built with a direct `SELECT`.
- `getMembership` loads all of the caller's memberships and filters by org in TypeScript. This is fine at current scale.
- `p_now` is still passed by the caller in these functions. This is a LOW residual, logged for follow-up. Using `now()` inside the database would remove it.
- The migration `0001` was edited in place. This is safe only because the migration has not yet run on real Postgres. Once it runs, later changes need new migration files.
- The Red Team retest must be run by a fresh agent before RT-0004 can close.
