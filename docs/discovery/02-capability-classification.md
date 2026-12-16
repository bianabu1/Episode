# EP-0002 — Capability Classification

Capability status vocabulary: `NOT_STARTED`, `IN_PROGRESS`, `IMPLEMENTED`, `VERIFIED`, `BLOCKED`.
Only `VERIFIED` capabilities may be reported as complete.

| Capability | Phase | Status | Notes |
|------------|-------|--------|-------|
| Documentation discovery and inventory | 0 | IN_PROGRESS | Inventory written; unread sources remain |
| Traceability matrix | 0 | IN_PROGRESS | `03-traceability-matrix.md` |
| Gap and contradiction register | 0 | IN_PROGRESS | `04-gap-register.md` |
| Boundary review | 0 | NOT_STARTED | `05-boundary-review.md` pending |
| Draft ADRs | 0 | IMPLEMENTED | Proposed only; none accepted |
| Root files (README, IMPLEMENTATION_PLAN, plan.json, plan schema) | 0 | IMPLEMENTED | Pending owner review |
| Handoff folder and run prompts | 0 | IMPLEMENTED | `docs/handoffs/` |
| Creative provider benchmark (EP-0009) | 0 | BLOCKED | Needs owner-supplied sandbox credentials |
| Monorepo scaffold, Docker, CI (Phase 1) | 1 | NOT_STARTED | Blocked until ADRs are accepted |
| Application code, schemas, integrations (Phases 2–13) | 2–13 | NOT_STARTED | Blocked by G0 and owner decisions |
