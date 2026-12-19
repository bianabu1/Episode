# ADR 0035: Studios and Team Workload

## Status

Accepted.

## Context

EP-0309 requires members, roles, studio assignments and delivery workload for planning. The blueprint forbids HR, payroll and productivity surveillance, so the team view must not become a per-person performance record.

## Decision

- **Studios are a tenant-scoped table.** `studios` and `studio_members` have RLS and FORCE RLS. Membership rows use composite foreign keys to `(org_id, user_id)`, so a studio cannot reference a user from another organization.
- **Campaigns get an optional studio.** `campaigns.studio_id` references `studios` through `(org_id, studio_id)`. Assignment changes use the campaign version check (P0409) and are refused for completed campaigns (55000).
- **Only agency roles can be studio members.** `add_studio_member` refuses non-agency roles (22023). Client viewers never appear in the team view.
- **Studio-level workload only.** `get_team_overview` returns campaign counts per studio by status and a count of unassigned open campaigns. It does not return per-person counts.
- **Who can do what.** Viewing the team requires an agency role. Studio creation, membership changes and assignment require approver roles (owner, admin, creative manager, marketing manager). Non-members get 404 on reads and 403 on writes, as in ADR 0032.
- **Removal cascades, and reads filter.** Removing a membership cascades to `studio_members`. A demoted member who keeps a row is still filtered out of the team view by `campaign_role_is_agency`.

## Known gaps

- **Per-person counts are out of scope.** Showing who has how many open campaigns is a workload-balancing feature and needs a separate decision.
- **Superuser-only verification.** Tests run on PGlite as superuser, so grants and FORCE RLS are not exercised here, as with EP-0305 to EP-0308.

## Consequences

- The team routes are registered in `apps/api/src/server.ts`. They are not yet in the BFF allowlist and need the team UI.
