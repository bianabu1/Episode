# Handoff: Phase 5 start (Phase 4 exit waived for now)

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0501, EP-0501a (in_progress), Phase 5
Branch / commit: feature/EP-0413-routing-engine / see git log for this commit

## Owner decision

The owner said: "skip this Phase 4 exit first for now, and in the end we'll come back for it." This is recorded as a waiver of the Phase 4 exit gate for Phase 5 work, not as approval of Phase 4 exit. The Phase 4 exit (EP-0408 live provider run) remains open and must be revisited. Phase 5 code is being built under this waiver.

## Done

- `database/migrations/0032_agent_registry.sql`: `agent_versions` with the full contract (identity fields from EP-0501a, permission scope, schema versions, timeout, retry, cost limit, escalation rule). A published version must have every field (a CHECK constraint, so direct inserts are checked too). Published versions cannot be updated or deleted (trigger). `publish_agent_version` is platform-owner only and lists missing fields in its error.
- No cost limit values are defined. The owner supplies them at publish time (ADR 0060 open decision).
- Tests: `packages/db/test/agent-registry.test.ts` (5 tests) and the real-server grant check.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Agent registry tests | 5 of 5 pass | `npx vitest run packages/db/test/agent-registry.test.ts` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Phase 4 exit (EP-0408 live run) | Waived for now by the owner; open to revisit | Owner |
| Cost limit values | Not defined in the guide | Owner |
| Next Phase 5 build step | EP-0502 envelopes, EP-0503 state machine, then EP-0507 and EP-0510 (ADR 0060 order) | Copilot |

## Next step

- EP-0502 (envelope validation), then EP-0503 (state machine), then EP-0507 and EP-0510 before any agent can call a tool.
