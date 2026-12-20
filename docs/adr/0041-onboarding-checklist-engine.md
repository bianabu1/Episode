# ADR 0041: Onboarding Checklist Engine

## Status

Accepted. These are recommended defaults. The owner has not yet confirmed them. The owner must confirm the scenario table (including C5b) and whether the stall signal must be pushed.

## Context

EP-0315 (build guide line 1102) needs a per-scenario onboarding checklist with progress and stall detection. A stalled onboarding must raise a signal within a configured time. Direct brands, agencies, and agency clients must see different checklists, and none may see the other models' concepts. ADR 0009 limits release 1 to scenarios B1, B2, C1, C2, C5a, and C5b.

## Decision

- **Progress is derived, not stored.** The checklist reads existing tables through `get_onboarding_facts` (migration `0018_onboarding.sql`). That SECURITY DEFINER function gates on `campaign_actor`. Non-members and client viewers raise 42501. Account scope on a non-agency org or a missing account raises P0002. The API maps both codes to 404, so IDs cannot be probed. There is no manual tick state.
- **Scenario selection is pure TypeScript** (`apps/api/src/onboarding/checklist.ts`). Direct brand: B1 with one member, B2 with two or more. Agency: C1 with one member, C2 with two or more. An account-scoped request on an agency is C5a.
- **Steps per scenario:**
  - B1: brand profile, first campaign, first approval.
  - B2: adds team member.
  - C1: first account, brand profile, first brief, first campaign, first approval.
  - C2: C1 plus team member.
  - C5a: first brief and first campaign. There is no approval step, because `client_grants` has no foreign key to `client_accounts` and cannot be linked to an account reliably.
- **Team member** completes when the org has at least two members. It has no `completedAt`, because membership has no invitation timestamp.
- **Stall is a read-time flag**, not a pushed notification. `stalled` is true when a step is incomplete and the latest activity is at least `ONBOARDING_STALL_HOURS` old (default 48, range 1 to 720). Activity is the latest of the baseline (org or account `created_at`), the latest member join, and completed step timestamps.
- **Endpoint:** `GET /organizations/:orgId/onboarding[?accountId=]`. It returns `{ onboarding }` and uses the session guard.
- **Only the scenario's own steps are returned.** A direct brand never receives agency steps.

## Deferred

- Pushed stall notifications. These would need the EP-0310 delivery path and a scheduler.
- Scenarios B3 to B6, C3, C4, C5c, C5d, and C6 to C8 (ADR 0009 later phases). C5b is pending owner confirmation.
- The client-facing checklist for agency clients.
- Export and report steps, because no schema exists yet.

## Consequences

- A scenario switch changes the checklist shape. For example, B1 becomes B2 when a second member joins, and C1 becomes C2. The UI must treat the list as the current view, not a fixed sequence.
- `first_account` is org-wide. An account created before the scenario started still completes that step. This is an accepted approximation.
- `latest_member_at` is used as an activity source, which approximates team progress.
- Stall is only visible when someone loads the checklist. An owner who never opens the app receives no signal until a notification path exists.
- The migration is append-only (`0018`). Changing the facts later requires a new migration.
