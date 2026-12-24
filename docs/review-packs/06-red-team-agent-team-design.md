# Proposed ADR: Red Team agent team design (EP-0516)

Status: proposed. Not accepted. Not implemented. The owner must accept or reject this design.

## Context
The guide asks for a Red Team agent team that probes the platform continuously, in addition to the human Red Team. An automated attacker
can run against the sandbox and the throwaway database. It must never reach production data or production secrets, and it must never
close a finding on its own.

## Decision (proposed)
1. The Red Team agent team runs in its own agent group, separate from customer and platform agents (see apps/api/src/agents/policy.ts, group isolation).
2. Its tools are read-only against the sandbox and the throwaway database, plus a write to docs/redteam/findings.json through a
   tool that records a finding. It has no tool to change a finding's status.
3. It cannot hold an approval (see apps/api/src/release/governance.ts, agents never approve).
4. Its runs use the same execution records and cost limits as other agents (EP-0509), so a runaway probe is stopped.
5. Every finding it records is reviewed by a human Red Team member before it counts. Only a retest by the Red Team closes it.
6. Its credentials are separate from the platform worker credential (EP-0510) and never reach production.

## Consequences
- The team finds issues continuously, but each finding still needs a human decision. This does not replace the human Red Team.
- Each probe produces evidence in the run record, so a human can replay what the agent did.
- The team cannot test provider behaviour until a provider is verified (EP-0408).

## Alternatives considered
- Human-only Red Team: slower, but no automated coverage between reviews.
- An agent that can close findings: rejected, because it removes the human check the rules of engagement require.

## Open questions for the owner
- Whether the team may run in CI on every pull request or only on a schedule.
- The budget limit per probe run (the guide does not set one; see pack 05).

## Decision record
Accepted / Rejected / Changed: __________   Decided by: ____________________   Date: __________
