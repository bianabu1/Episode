# ADR 0009: Release-1 scenario marking rule

Status: **Accepted under the owner's delegation** ("do the recommendation thing you think better"). Owner: bburish. Approver: bburish (delegated). The per-scenario table must be confirmed by the owner before Phase 3 exit.

## Context

Blueprint Part 33 requires the owner to mark each scenario as release 1, later, or out, and to record the marking as an ADR. No release-1 flow may depend on an undecided item.

## Decision

1. A scenario is **release 1** only if it is on the core request-to-approved-deliverable path defined by Parts 2, 27 and 33: brief, campaign, generation or upload, review, approval, and export or report. Anything else is **later** by default.
2. A scenario that needs a provider, channel or capability still in the EP-0009 benchmark is **later** until that benchmark passes for it.
3. Publishing to a social channel is **later** until its connector has its own ADR (ADR 0006, row "Platforms").
4. The Guide's L2 assisted actions stay **later** (Part 32.3, already decided).

## Consequences

- Phase 1 to 6 scope is bounded by this rule. Scenarios marked later are not built.
- Marking is recorded per scenario ID in Part 33 and tracked in `plan.json` when the phase needs it.
