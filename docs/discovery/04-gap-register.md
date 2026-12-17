# EP-0004 — Gap and Contradiction Register

Severity: **P0** blocks development. **P1** must be resolved before the affected phase. **P2** is a documentation fix.

| ID | Sev | Gap or contradiction | Evidence | Resolution path |
|----|-----|---------------------|----------|-----------------|
| G-001 | P0 | No written owner G0 approval is on file. The owner's "you have all my approvals" is not recorded as G0 approval for the audit and Phase 1. | Activation prompt gating rules | Owner confirms G0 in writing |
| G-002 | P0 | Framework, monorepo tooling, tenancy strategy, and auth provider are undecided. Phase 1 cannot start without them. | Build Guide §16.4 | Proposed ADRs `docs/adr/0001`–`0004` for owner acceptance |
| G-003 | P1 | HTML spec describes two domains. Blueprint describes three workspaces plus Direct Brand. | HTML spec vs `blueprint.md` Part 4 | Adopt blueprint model; record in boundary review |
| G-004 | P1 | HTML spec uses "Platform Super Admin". Blueprint uses "Platform Admin". | Naming across documents | Adopt "Platform Admin"; confirm with owner |
| G-005 | P1 | HTML spec embeds an outdated blueprint. | Activation prompt says the embedded version is stale | Use `blueprint.md` v1.3 as the source of truth |
| G-006 | P1 | Second Build Guide (`EPISODE — Phase-by-Phase…`) may conflict with `EPISODE_Build_Guide.md`. | Read in the spec review pass | Reconciled in G-012 to G-017 |
| G-007 | P1 | Visual Identity document was not read before. | Read in the spec review pass | Findings recorded in G-013 to G-017 |
| G-008 | P1 | Owner decisions from HTML §16 are unresolved: platforms, payment provider, tiers and credits, LLM/image/video/voice routing, locales, retention, hierarchy and seats, SLOs and DR, approval policy, mobile scope, API paths and physical schema. | HTML spec §16 | One ADR per decision, owner-approved |
| G-009 | P2 | Blueprint example port ranges conflict with real port availability. | EP-0108 note | Verify ports at runtime per worker |
| G-010 | P2 | `psql`, `redis-cli`, and `terraform` are not installed locally. | EP-0008 snapshot | Install in Phase 1 or use containers |
| G-011 | P0 | EP-0009 (creative provider benchmark) needs owner-supplied sandbox credentials. | Build Guide Phase 0 | Owner provides credentials; task stays BLOCKED until then |
| G-012 | P1 | Blueprint version citations are stale. Build Guide cites v1.1 and v1.4 and Visual Identity cites Part 40. | Spec review | Blueprint v1.3 is authoritative. Fix citations in the next doc pass |
| G-013 | P1 | Motion token values are named in the Build Guide but not given. Visual Identity §2.9 gives instant 0, fast 120, base 200, slow 320, expressive 520 ms. | Spec review | Visual Identity values are authoritative |
| G-014 | P1 | Namespaces differ. Visual Identity §0.2 lists five (includes Shared and Direct Brand). Build Guide says four surfaces. | Spec review | Owner confirms with VI D-ROUTES |
| G-015 | P2 | "Tier" is overloaded: production tiers A/B/C (Build Guide §17.3) vs UI expressive/operational tiers (Build Guide §18.4, VI §1.2). | Spec review | Rename one set before implementation |
| G-016 | P2 | Reflow: VI §2.6 says 200% zoom, VI §11 says 400% width. | Spec review | Clarify in VI; use the stricter 400% width test until then |
| G-017 | P1 | Visual Identity component catalogue (C-01 to C-30, A-01 to A-22), screen registry, and 19 Studio stages are not covered by the Build Guide. | Spec review | Add to the phase plan before EP-0105 |
| G-018 | P1 | Owner decisions from G-008 have recommended defaults recorded in ADR 0006, accepted under delegation. Revisit before the phase that depends on each. | ADR 0006 | Owner reviews ADR 0006 |
| G-019 | P1 | Database tests needed a running Postgres with credentials and Docker. | Environment (EP-0008) | Resolved: `packages/db` uses in-process PGlite, so tests need no server, Docker, or credentials |
| G-020 | P1 | Pre-development audit (first version) wrongly marked email authentication (SPF, DKIM, DMARC) and signed URLs as missing P0. Both are in blueprint Parts 34.4 and 36.10; the gap was missing testable detail. An early grep count was misread. | `docs/audit/PRE_DEVELOPMENT_AUDIT.md` | Resolved: audit corrected to P1; ADR 0007 (email authentication) and ADR 0008 (signed URLs) added under delegation |
| G-021 | P1 | Email authentication and signed-URL parameters are now proposed (ADR 0007, 0008), not yet implemented or tested. | ADR 0007, ADR 0008 | Owner reviews both; implement acceptance tests in Phases 7 and 4 |
| G-022 | P1 | Full blueprint read completed (lines 1–3564; no appendices exist). Part 33 requires a release-1 marking per scenario, recorded as an ADR. | `blueprint.md` Part 33; ADR 0009 | ADR 0009 gives the marking rule. Owner confirms the per-scenario table before Phase 3 exit |
| G-023 | P1 | Part 35 requires a failure-cost policy matrix. It was not defined. | `blueprint.md` Part 35; ADR 0010 | ADR 0010 accepted under delegation; billing tests must follow it |
| G-024 | P1 | Part 30.10 lists five open UI decisions (agent identity, white-label, motion library, brand direction, localization). | `blueprint.md` Part 30.10; ADR 0011 | ADR 0011 gives defaults. Brand direction still needs explicit owner approval before design system v1 |
| G-025 | P2 | Part 32 requires Guide replies in the user's language, and Part 25.9 fixes the interface to English. The two rules need an explicit reconciliation. | `blueprint.md` Parts 25.9 and 32.2; ADR 0012 | Resolved by ADR 0012 under delegation |
| G-026 | P1 | Task IDs collide. `plan.json` uses its own IDs (EP-0102 "Typed config"), while the Build Guide uses EP-0102 "Local environment". Tracking by ID is ambiguous. | `plan.json`; `EPISODE_Build_Guide.md` lines 123–178 | Use Build Guide IDs in future plan updates, or add an alias column. Owner decides |
| G-027 | P2 | `proxy.ts` checks cookie presence only, and API session validation is not implemented. | `apps/web/proxy.ts`; `docs/adr/0014-frontend-shell-and-token-pipeline.md` | Implement API session validation before any protected data route |
| G-028 | P2 | Red Team gate and findings schema cannot enforce who edits `findings.json`. The rule is process-only. | `docs/redteam/RULES_OF_ENGAGEMENT.md` | Add CODEOWNERS on `docs/redteam/` once a remote exists |
| G-029 | P2 | Version-age policy is not implemented. License allow-list is in place (`packages/supply-chain-policy`, `npm run license:check`), but sharp (LGPL-3.0-or-later) and caniuse-lite (CC-BY-4.0) are accepted exceptions awaiting owner sign-off. | `EPISODE_Build_Guide.md` EP-0110 | Owner to approve or replace the two license exceptions. Add a registry publish-age check before Phase 2 exit. |
| G-030 | P2 | Flaky test: `packages/test-coordinator` demo tests failed 2 of 3 coverage runs and passed on reruns. The demo rewrites `docs/evidence/ep-0108-parallel-workers.json`. | `packages/test-coordinator`; `docs/evidence/ep-0108-parallel-workers.json` | Isolate the demo output path per run or run serially; investigate before Gate 2 |
