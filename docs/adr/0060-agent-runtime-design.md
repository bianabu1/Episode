# ADR 0060 — Agent runtime design (Phase 5, proposed)

Status: **Design accepted under the owner's standing approval ("do the recommendation"), recommended defaults for the four open decisions below. No Phase 5 code is started.** Phase 5 entry requires Phase 4 exit approval (build guide section 7), which is not yet met (EP-0408). Owner: bburish. Review trigger: before Phase 5 starts.

## Context

The build guide (section 7) defines the agent runtime: a durable runtime where agents execute authorized tasks through persisted records, with separate identities, scopes, queues, credentials and context for customer and platform agents. Its tasks EP-0501 to EP-0510 leave several design choices open: where state lives, how policy is enforced, how the two agent groups are isolated, and how a run is replayed.

## Decisions (recommended defaults)

1. **State lives in PostgreSQL.** Tasks, events, approvals and artifacts are tables with tenant RLS, written through functions as in migrations 0007 to 0030. A run is reconstructable from these rows alone (EP-0509). No agent keeps state in memory or in a chat transcript that is not stored.
2. **The state machine is enforced in the database.** A transition function accepts only the edges in EP-0503 and records every rejected attempt. Availability is a separate field from task status, so "available" never means "complete".
3. **Policy is deterministic code, not model output.** A policy engine in the execution service evaluates every tool call against the registry (EP-0507). Default is deny. The model can propose a call; it cannot widen permissions. Injected text in documents is data, never policy input.
4. **Two agent groups, two isolation boundaries.** Customer and platform agents run in separate worker pools, with separate database roles, separate queues, storage prefixes and vector indexes (EP-0510). A platform agent reads customer content only through an authorized, audited support grant (ADR 0019 and 0021).
5. **Approvals are persisted records.** An approval has an approver role, an expiry and a version binding. The agent waits in `WAITING_APPROVAL` and resumes only on a recorded approval (EP-0508). Separation of duties follows ADR 0017: the requester cannot approve their own high-risk action.
6. **Model calls go through the routing and fallback code** (ADR 0051 to 0054). Agents do not call providers directly, so the data-terms block (G5) and decision records (G2) apply to agents too.
7. **Context is task-scoped and fetched on demand** (EP-0506). Each context item carries an owner, source, timestamp, classification and access policy. Retrieval is filtered by tenant in the same query, not after it.

## Proposed build order

1. EP-0501 and EP-0501a: registry record with a complete contract, immutable once published, plus identity fields.
2. EP-0502: envelope schemas (validation only, no execution).
3. EP-0503: state machine as a database function, with rejected transitions logged.
4. EP-0507 and EP-0510: tool registry, policy engine and group isolation, before any agent can call a tool. These come first because they carry the security boundary.
5. EP-0509: execution events and replay.
6. EP-0504, EP-0505, EP-0506, EP-0508: orchestrator, Team Leaders, context and approvals, built on the above.

Each step gets tests and a Code Red Team pass (section 27) before the next.

## Open decisions for the owner

Recommended defaults accepted under the owner's standing approval:

- **Platform agent database role:** a separate role, not the shared application role.
- **First departments:** Creative, Production and Marketing, as the guide names them.
- **Worker hosting:** a separate process per agent group.

Still open, because the guide gives no values:

- **Cost limits per tenant and per task.** No numbers are defined anywhere in the guide. EP-0509 needs them before it can be built.

## Consequences

- No Phase 5 code changes. Ledger entries EP-0501 to EP-0510 remain `not_started`.
- Phase 5 cannot start until Phase 4 exit is approved. This ADR does not change that gate.

## Options considered

- Store agent state in an external workflow service. Rejected for release 1: it moves tenant data outside the row-level security boundary and needs its own review.
- Let the model decide tool permissions. Rejected: the guide forbids it, and prompt injection makes it unsafe.
- One worker pool with one credential set for both groups. Rejected: the guide lists this as a failure mode.
