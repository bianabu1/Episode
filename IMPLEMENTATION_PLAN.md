# EPISODE — Implementation Plan

Status: Phase 0 in review. The plan is gated (see [plan.json](plan.json)).

## Gates

| Gate | Meaning | Status |
|------|---------|--------|
| G0 | Pre-development audit, Red Team review, and written owner approval | In review; zero P0 gaps not yet reached (see [gap register](docs/discovery/04-gap-register.md)) |

## Phase 0 — Discovery and documentation (no application code)

| ID | Task | Status |
|----|------|--------|
| EP-0001 | Source document inventory | Completed |
| EP-0002 | Capability classification | Completed |
| EP-0003 | Traceability matrix | In progress |
| EP-0004 | Gap and contradiction register | In review |
| EP-0005 | Boundary review | Not started |
| EP-0006 | Draft ADRs ([0001](docs/adr/0001-application-framework.md) to [0008](docs/adr/0008-signed-url-policy.md)) | Completed (0005 to 0008 under owner delegation) |
| EP-0007 | Root files | In review |
| EP-0007a | Handoff folder and run prompts | In review |
| EP-0008 | Environment reconnaissance | Completed |
| EP-0009 | Creative provider benchmark | Blocked: needs owner-supplied sandbox credentials |

## Blocking decisions before Phase 1

1. Accept or amend ADRs 0001–0004 (framework, monorepo, tenancy, auth provider).
2. Confirm G0 in writing.
3. Resolve the owner decisions in the gap register (G-008).

## Phases 1–13

Not started. Each phase begins only after the previous phase is VERIFIED and the owner approves the handoff. Phase details live in [EPISODE_Build_Guide.md](EPISODE_Build_Guide.md).
