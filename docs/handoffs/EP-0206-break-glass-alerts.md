# Handoff: Break-glass tenant alerts (G3)

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0206 (completed; not reopened). Closes the (b) option of EP-0005 gap G3.
Branch / commit: feature/EP-0413-routing-engine / see git log for the G3 commit

## Done

- `database/migrations/0026_break_glass_alerts.sql`:
  - `tenant_security_alerts` with tenant RLS (`FORCE`).
  - `platform_request_break_glass` redefined with the same checks as migration 0005. It now writes one alert per `organization_owner` in the same transaction as the grant and its audit rows.
  - `list_security_alerts(token, org)`: returns the caller's own alerts. Only the organization owner passes; other members get SQLSTATE 42501.
- The migration 0005 comment said a notification service would send the customer alert from the tenant audit row. No such service exists in `apps/`, so the alert was missing. This migration writes it directly.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Break-glass alert reaches the owner, non-owner refused | Pass | `packages/db/test/db.test.ts`, "alerts every organization owner when break-glass access is granted" |
| Existing break-glass rules (reauth, reason, one-hour TTL, rate limits) | Pass | same file, existing break-glass test |
| Migration applies | Pass | `packages/db` test run (66 tests across db and routing-decisions) |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Two-person approval for break-glass (EP-0005 option a) | Needs a process decision: who approves, and how | Owner |
| Delivering the alert by email or in-app notification | Only the database record exists; the notification service is not built | Owner or notification follow-up |
| Owner acceptance of G3 | Boundary review requires owner approval before a gap is closed | Owner |

## Decisions made (and whether delegated)

- Used a dedicated alert table rather than `notifications`. `notifications` requires an asset on every row and only accepts review kinds, so reusing it would have changed the delivery path (delegated: the recommended option (b), with the least schema change).

## Next step

- Owner to accept G3 and decide on two-person approval. Then build the notification delivery that reads `tenant_security_alerts`.
