# ADR 0006: Recommended defaults for open owner decisions

Status: **Accepted under the owner's delegation** ("do the recommendation thing you think better"). Owner: bburish. Approver: bburish (delegated). Each default below must be revisited before the phase that depends on it. A default is not a business commitment. Nothing in code depends on these until that phase starts.

## Decisions

| Area (HTML §16 / Build Guide §16.4) | Recommended default | Revisit before | Notes |
|---|---|---|---|
| Platforms | Web app first, responsive. Native mobile out of scope for v1. Social-publishing connectors are added one per ADR. | Phase 5 (publishing) | No connector is built until its ADR exists. |
| Mobile scope | Out of scope for v1. | Phase 1 review | Revisit only with a product decision. |
| Payment provider | Stripe. | Billing phase | Not implemented yet. |
| Tiers and credits | Not decided. Build a credits ledger abstraction only when billing starts. | Billing phase | No code depends on tier values today. |
| LLM / image / video / voice routing | One provider interface per modality. The concrete provider is chosen by the EP-0009 benchmark. | EP-0009 | EP-0009 is still blocked on sandbox credentials. |
| Locales | en-US first. All user-facing strings go through message keys from the start. RTL deferred. | Phase 3 | Keeps later translation cheap. |
| Retention | Audit log kept 1 year. Content soft-deleted, then hard-deleted on request. | Phase 2 review | Matches blueprint audit requirements. |
| Hierarchy and seats | Organization, then workspace/brand, then member. Seats follow the plan. | Phase 2 and billing | Membership table is organization-scoped today (migration 0001). |
| SLOs and DR | 99.5% monthly availability for v1. RPO 24 hours, RTO 4 hours until managed backups exist. | Phase 13 (release) | Targets, not measured yet. |
| Approval policy | Content requires approval (`content.approve`) before publish. Creative or Marketing Manager approves. | Phase 3 | Matches ADR 0005 matrix. |
| Physical schema | Postgres. Every tenant table has `org_id` with row-level security (migration `0001_identity_and_tenancy.sql`). | Phase 2 | Implemented and tested. |
| Auth provider | Self-hosted in `packages/auth` (ADR 0004). | Before production | |
| Permission matrix | As in ADR 0005. | Phase 4 | |

## Consequences

- Phases that depend on an open default can proceed behind an interface.
- The owner can override any row. An override is a new ADR that supersedes this one for that row.
