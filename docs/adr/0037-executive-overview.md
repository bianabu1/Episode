# ADR 0037: Executive Overview

## Status

Accepted.

## Context

EP-0311 gives agency leaders one page that shows where work stands: campaigns by status, asset review state, and the caller's unread notifications. The overview aggregates tenant data, so it must follow the same access rules as the rest of the API.

## Decision

- **Agency roles only.** The overview is for agency roles (`campaign_role_is_agency`). Client viewers get 404, not 403, so they cannot tell the page exists. This extends ADR 0032, where non-member reads return 404. This is a recommended default; the owner has not confirmed it.
- **Single SECURITY DEFINER read.** `get_executive_overview(p_token_hash, p_org)` runs the aggregation in SQL with `campaign_actor` and the role check. Tables get no direct grants for `episode_app`.
- **Campaign counts are zero-filled.** Every status from the campaign state machine (`draft`, `in_review`, `approved`, `active`, `paused`, `completed`) appears, so the UI can show empty states without special cases.
- **Asset review state uses the latest version and decision.** An asset's state is read from its latest version. The latest `seq` decision maps to `approved` or `needs_revision`. No decision means `awaiting_review`.
- **Unread notifications are per caller.** The count covers only the caller's own notifications, so one member's inbox is not visible to another.
- **Drill-through targets.** Each KPI links to the list that already exists (campaigns list, asset library filtered by review state, notifications). The overview stores no copy of the data.

## Consequences

- Migration `0015_executive_overview.sql` adds the function and its grants.
- Route `GET /organizations/:orgId/overview` returns the counts as JSON.
- The overview is computed on each request. There is no cache, so it always reflects current state. Large tenants may need a materialized view later.
- Tests run as PGlite superuser, so the grant and role checks are not exercised end to end, as with earlier phases.
