# EPISODE Pre-Development Audit

Status: Complete for Phase 0. Gate G0 is **CONDITIONALLY READY** (see Decision).
Date basis: local document review plus web searches run in this session.

## 1. Scope and method

| Item | What was done | Limit |
|---|---|---|
| `blueprint.md` (v1.3, Parts 1–39) | Heading map of all 39 parts; keyword grep for controls (refund, idempotency, webhook, prompt injection, budget, backup, ledger, approval, DMARC/DKIM, signed URL, retention) | **Not read line by line.** Phase 1 of the audit prompt requires a full read. Findings below come from grep and are marked as such. |
| `EPISODE_Build_Guide.md` | Read the phase structure and grep for gates and tasks | Partial |
| `EPISODE — Phase-by-Phase Build Guide for Claude Code.md` | Grep, plus a background read-only review of its consistency with the blueprint (gap register G-012 to G-019) | Partial |
| `EPISODE_Visual_Identity_and_UI_UX_Design_System.md` | Background review; motion, namespace, tier, and reflow conflicts recorded | Partial |
| `EPISODE_Master_End_to_End_Claude_Code_Specification.html` | Grep only. Treated as an older embedded copy, not a source of truth | Partial |
| Providers (Veo, Runway, Kling, HeyGen, ElevenLabs) | Five web searches; snippets only | Pricing and limits can change; see `PROVIDER_TECHNICAL_VALIDATION.md` |
| Code | Typecheck and 32 Vitest tests pass; 94% statements coverage | Foundation only; no real PostgreSQL run |

## 2. Summary of findings

| ID | Severity | Finding | Evidence | Action |
|---|---|---|---|---|
| A-01 | P1 (corrected from P0) | Email authentication is required (Part 34.4) but has no record values, rollout order, or pass/fail gate, so it cannot be tested. | `blueprint.md` 34.4 names SPF, DKIM, DMARC, and TLS reporting. | Closed by ADR 0007 (rollout stages, record rules, send gate). Implement in Phase 7. |
| A-02 | P1 (corrected from P0) | Signed URLs are required (36.10) but have no lifetime, binding, or revocation rule. | `blueprint.md` 36.10 says "short-lived signed URLs"; 36.12 lists expiry tests. | Closed by ADR 0008 (5-min download TTL, object and org binding, re-sign checks). Implement in Phase 4. |

| A-03 | P1 | Build Guide and Visual Identity cite stale blueprint versions. | G-012 | Update citations. |
| A-04 | P1 | Motion durations, namespace count, reflow standard, and the word "tier" conflict across documents. | G-013 to G-016 | Owner decision or doc fix before the UI phase. |
| A-05 | P1 | Provider list in the blueprint is candidate-only. No Provider Integration Matrix exists. | Blueprint around line 3219; `docs/integrations/` does not exist. | Draft matrix created as part of Phase 0 follow-up. Benchmark (EP-0009) is blocked until sandbox credentials are supplied. |
| A-06 | P1 | Provider commercial terms affect the product. HeyGen requires consent for avatars and digital twins. ElevenLabs free-tier output cannot be used commercially, and it keeps a perpetual training license on voice data. | Web search snippets (see provider doc) | Make consent and licence checks product requirements. |
| A-07 | P2 | Privacy: the blueprint covers retention and deletion (Part 31.6) but has no data map or DPA template. | Blueprint lines 2387–2390 | Owner and counsel input (decision D7). |
| A-08 | P2 | Audit scope gap: the blueprint has no named audit-log retention period. | Grep on retention returns general statements only. | Add to the open-decision list. |

Correction: the first version of this audit marked A-01 and A-02 as P0 "Missing" because an early grep was misread. Both requirements are in the blueprint (Parts 34.4 and 36.10). The real gap was missing testable detail, which ADR 0007 and ADR 0008 now fill. Both are now P1.

## 3. Decision

**CONDITIONALLY READY** for Phase 0 documentation, the foundation code that exists, and the non-provider phases.

**NOT READY** for any live provider integration until A-05 and A-06 are closed (sandbox evidence and consent and licence rules).

**Phase 4 and Phase 7 may start** now that ADR 0007 and ADR 0008 give testable detail. Their acceptance tests must pass before those phases are marked done.

No P0 remains open. The scores below are judgment-based, not a formula.

## 4. Readiness score (0–100)

| Area | Score | Reason |
|---|---|---|
| Product scope and blueprint coverage | 80 | Full read of `blueprint.md` lines 1–3564 completed (Parts 1–39; no appendices exist). Four open decisions found and recorded as ADRs 0009–0012 (G-022 to G-025). No new P0 gap. |
| Architecture and ADRs | 75 | ADRs 0001–0006 accepted. ADR 0005 and 0006 were accepted under the owner's delegation, not individually reviewed. |
| Security and tenancy | 65 | RLS and scrypt/session code exist and are tested. Email auth and signed URLs are specified (ADR 0007, 0008) but not implemented. |
| Provider readiness | 35 | Candidates only. No sandbox, no matrix, and consent/licensing rules unconfirmed. |
| Testing and CI | 60 | 32 local tests pass. CI is not run on GitHub. No PostgreSQL run. |
| Documentation consistency | 55 | Four known conflicts (G-012 to G-016). |
| Operations and recovery | 40 | Backup and restore are named in the blueprint; no runbook or drill evidence. |

## 5. Owner items

1. Written G0 approval: confirm that the verbal approval counts (G-001).
2. Review ADR 0005 (permissions) and ADR 0006 (recommended defaults), which were accepted under delegation.
3. Decide the motion, namespace, and tier conflicts (G-013 to G-016).
4. Provide provider sandbox credentials for EP-0009.
5. Confirm the data-processing and retention position with counsel (D7, A-07).

## 6. Related files

- [REQUIREMENTS_TRACEABILITY_MATRIX.md](./REQUIREMENTS_TRACEABILITY_MATRIX.md)
- [ARCHITECTURE_GAP_ANALYSIS.md](./ARCHITECTURE_GAP_ANALYSIS.md)
- [CROSS_DOCUMENT_CONSISTENCY_REPORT.md](./CROSS_DOCUMENT_CONSISTENCY_REPORT.md)
- [PROVIDER_TECHNICAL_VALIDATION.md](./PROVIDER_TECHNICAL_VALIDATION.md)
- [SECURITY_AND_OPERATIONAL_READINESS.md](./SECURITY_AND_OPERATIONAL_READINESS.md)
- [TESTING_COVERAGE_AUDIT.md](./TESTING_COVERAGE_AUDIT.md)
- [PRE_DEVELOPMENT_ACTION_PLAN.md](./PRE_DEVELOPMENT_ACTION_PLAN.md)
- [RED_TEAM_PLAN_REVIEW.md](./RED_TEAM_PLAN_REVIEW.md)
