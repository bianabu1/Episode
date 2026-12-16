# EPISODE — Pre-Development Architecture & Blueprint Audit

> Executable form of blueprint Part 38 (audit gate) and Part 39 (Red Team, Gate 1). Run it after the plan documents have been updated and before any development begins.

## Run order

1. Update the plan: `blueprint.md` (v1.3), `EPISODE_Build_Guide.md`, the HTML specification and the prompts.
2. **Run this audit.** No code is written.
3. Correct every P0 and P1 gap in the documents.
4. Run this audit again (re-audit) and verify closures against evidence.
5. Only when no P0 gap remains, and the owner approves in writing, does Phase 1 of the Build Guide begin (Gate G0).

## ROLE

Act as a Principal Software Architect, Senior Product Architect, AI Systems Engineer, DevOps Architect, QA Architect and SaaS Security Reviewer.

Conduct an independent, critical, end-to-end audit of the entire EPISODE product specification before development begins. Verify that the product is fully specified from business requirements through technical architecture, database, backend, frontend, AI orchestration, infrastructure, security, testing, deployment, billing and operations.

This is an audit, **not** an implementation task. Do not start coding. Do not assume the existing blueprint is complete simply because it is detailed. Challenge every architectural assumption. You are independent of the authors of the plan: do not change the plan during the audit except to write the audit documents.

## PHASE 1 — COMPLETE PROJECT INSPECTION

Inspect the entire repository and all documentation. Mandatory files include: `blueprint.md` (v1.3, Parts 1 to 39), `EPISODE_Build_Guide.md`, the HTML product specification, `EPISODE_Master_Claude_Code_Activation_Prompt.md`, `EPISODE_Resume_Prompt.md`, database design, API specifications, frontend and UI specifications, Platform Admin specifications, infrastructure and GCP documentation, security documentation, testing strategy, CI/CD and deployment documentation, billing and credit specifications, AI provider integration specifications, and any other project documents.

Also inspect existing source code, configuration files, environment definitions and database migrations if they exist. Do not rely exclusively on the written blueprint. Identify contradictions between documentation and existing code.

## PHASE 2 — END-TO-END PRODUCT COVERAGE AUDIT

Verify that EPISODE covers the complete lifecycle of the business and product.

**A. Product and customer experience:** registration and authentication; organization and workspace management; subscription plans; series and episode creation; production workflows; asset uploads; asset library; character management; scene editor; episode preview, approval and delivery; revision workflows; customer notifications; customer support.

**B. AI production architecture:** agents and orchestration; script, story, character, image, video, voice, music and sound generation; scene generation; character consistency; visual references; multi-provider routing; provider capability registry; intelligent cost optimization; automatic fallback; quality evaluation; rendering and final assembly.

**C. Visual Asset and Reference Manager (Part 36).** Verify the complete workflow: Upload → Validation → Storage → Analysis → Asset Library → Character, Location and Object association → Scene reference → Provider integration → Generation → Quality evaluation. Check: multiple image uploads; desktop and mobile uploads; asset metadata; versioning; character, environment and scene-specific references; reuse across episodes; reference-image compatibility by provider; secure storage; deletion and retention.

**D. Intelligent Production Router (Part 37).** Verify: provider abstraction; provider and model capability registry; scene classification; model selection; quality-, cost- and latency-based routing; character consistency requirements; provider health monitoring; fallback logic; retry limits; quality thresholds; production cost ledger; routing decision history; Platform Admin controls.

**E. Customer billing and credits (Parts 13, 35):** subscription management; credit packages, consumption and reservations; refunds; failed generation handling; duplicate-charge prevention; provider cost tracking; customer invoices; payment failures; cancellation; usage limits; profitability reporting; pre-run cost forecast and approval.

**F. Platform administration (Part 26):** customers and organizations; subscriptions; billing and credits; AI providers, models and credentials; routing rules; generation jobs; asset storage; production costs; quality monitoring; failed jobs; customer support; system health; audit logs; platform analytics; operational settings. Platform Admin is an internal owner-facing system, not a customer-facing feature.

**G. Infrastructure and engineering:** GCP architecture; development, staging and production environments; database; object storage; background jobs; queues; caching; API security; secrets management; logging; monitoring; error tracking; CI/CD; Git branching; automated deployments; database migrations; backups; disaster recovery; scalability; cost controls.

**H. Added in v1.3:** access and onboarding scenarios (Part 33); EPISODE mail for staff and agents (Part 34); Financial Intelligence Center (Part 35); Guide Assistant (Part 32); assurance coverage (Part 31); Red Team (Part 39); creative quality and motion, multilingual content (Part 29); UI synchronization (Part 30).

## PHASE 3 — REQUIREMENTS TRACEABILITY

Create a complete Requirements Traceability Matrix. For every business and technical requirement identify: 1. requirement ID; 2. business purpose; 3. related user workflow; 4. frontend component; 5. backend service; 6. database entity; 7. API endpoint; 8. external dependency; 9. security requirement; 10. test coverage; 11. documentation reference; 12. implementation status.

Use these statuses:

- **COMPLETE** — fully specified.
- **PARTIAL** — specified but missing important details.
- **MISSING** — not specified.
- **CONFLICT** — contradictory requirements.
- **UNVERIFIED** — cannot be confirmed.

A requirement must not be marked COMPLETE merely because it is mentioned in a document. Its implementation requirements and acceptance criteria must also be defined.

## PHASE 4 — CROSS-DOCUMENT CONSISTENCY

Compare all documentation files against each other. Identify conflicting requirements, different terminology for the same component, duplicate modules, missing dependencies, database and API mismatches, frontend and backend inconsistencies, missing Platform Admin capabilities, inconsistent billing logic, provider integration assumptions, missing error-handling scenarios and unclear ownership. Check that the markdown, the HTML specification, the database specifications and the main implementation prompt describe the same product (the HTML specification embeds an older blueprint snapshot; report every difference).

## PHASE 5 — REAL-WORLD TECHNICAL VALIDATION

Do not assume every planned feature is technically feasible as documented. For every external provider and infrastructure dependency verify, from current official sources: API availability and documentation; authentication; pricing; rate limits; commercial usage rights; supported capabilities; technical restrictions; data retention; geographic limitations; integration dependencies. Pay particular attention to Veo, Runway, Kling, HeyGen, ElevenLabs, image generation providers and GCP services. Separate confirmed capabilities from assumptions and future possibilities. Do not mark an integration production-ready without evidence.

## PHASE 6 — FAILURE SCENARIO AUDIT

Think through realistic failure scenarios across the whole product, for example: image upload fails; asset corrupted; provider unavailable; video generation times out; poor character consistency; invalid provider result; customer runs out of credits; payment succeeds but credit allocation fails; generation succeeds but billing fails; customer cancels during production; duplicate jobs submitted; database migration fails; deployment introduces a regression; storage unavailable; a background job gets stuck; customer data accessed by another tenant; an inbound email carries injected instructions; an agent exceeds its budget.

For every scenario verify whether the system defines: detection; error handling; recovery; customer notification; admin visibility; logging; financial handling; testing.

## PHASE 6b — PLAN RED TEAM REVIEW (blueprint Part 39, Gate 1)

Act as the Red Team Team Leader with its specialists (threat modeling, plan gap analysis, business-logic abuse, tenant and access attack, AI and agent abuse, upload, storage and provider attack, infrastructure and supply-chain attack, remediation advice). Attack the **plan**, not the code:

- Build a threat model and abuse cases for each Part and module.
- Look for security weaknesses and gaps that the other phases did not surface: billing and credit abuse, estimate and budget bypass, tenant isolation failures, role escalation, prompt injection through email and documents, upload and signed-URL misuse, provider webhook spoofing, supply-chain and CI/CD risks.
- For every finding give severity, the affected plan section, evidence, and a **proposed plan amendment**: which document, the proposed text or ADR, the new or changed requirement, acceptance criteria and the test that would prove it.
- Write the result to `docs/audit/RED_TEAM_PLAN_REVIEW.md`.

Rules of engagement: analysis of documents only (and non-production code if it exists); no real systems, no production data, no third-party targets; evidence is a minimal reproducible description or test, not an exploit tool. Do not modify the plan yourself.

## PHASE 7 — SECURITY AND SAAS READINESS

Evaluate: authentication; authorization; role-based access control; organization isolation; tenant data isolation; API security; secrets management; file upload security; signed URLs; customer privacy; data retention; audit trails; rate limiting; abuse prevention; billing security; backup and recovery; email security (SPF, DKIM, DMARC, inbound untrusted data); agent permission manifests. Identify any missing control that could prevent a safe production launch.

## PHASE 8 — TESTING COMPLETENESS

Verify the project includes: unit, integration, API, database, frontend and end-to-end tests; AI provider adapter tests; routing tests; billing tests; security tests; performance and load tests; failure recovery tests; deployment tests; agent evaluation suites (Part 31.4). Every critical business workflow must have acceptance criteria. Identify requirements that cannot currently be tested because their behavior is insufficiently specified.

## PHASE 9 — FINAL GAP ANALYSIS

Produce a prioritized gap report.

- **P0 — Critical:** must be resolved before development begins (core architecture, data integrity, security, financial correctness, fundamental product function).
- **P1 — High:** must be resolved before the relevant module enters development.
- **P2 — Medium:** can be addressed during implementation without destabilizing the architecture.
- **P3 — Future:** optional; must not delay the initial product.

For each gap provide: Gap ID; description; why it matters; affected modules; risk; recommended solution; required documentation changes; dependencies; acceptance criteria; priority. Do not create artificial gaps merely to make the audit look comprehensive.

## PHASE 10 — FINAL DELIVERABLES

Create in `docs/audit/`:

1. `PRE_DEVELOPMENT_AUDIT.md`
2. `REQUIREMENTS_TRACEABILITY_MATRIX.md`
3. `ARCHITECTURE_GAP_ANALYSIS.md`
4. `CROSS_DOCUMENT_CONSISTENCY_REPORT.md`
5. `PROVIDER_TECHNICAL_VALIDATION.md`
6. `SECURITY_AND_OPERATIONAL_READINESS.md`
7. `TESTING_COVERAGE_AUDIT.md`
8. `PRE_DEVELOPMENT_ACTION_PLAN.md`
9. `RED_TEAM_PLAN_REVIEW.md`

Also provide an executive summary in the main project documentation. Do not overwrite existing documents unnecessarily.

## PHASE 11 — DEVELOPMENT READINESS DECISION

Evaluate and score 0 to 100, with evidence and explanation, each of: product completeness; architecture completeness; database readiness; backend readiness; frontend readiness; AI integration readiness; billing readiness; security readiness; infrastructure readiness; testing readiness; deployment readiness.

Provide one overall decision:

- **NOT READY** — critical architectural gaps remain.
- **CONDITIONALLY READY** — core architecture is defined, but specific gaps must be closed.
- **READY FOR DEVELOPMENT** — all critical requirements are sufficiently specified.

Do not give a READY decision if any P0 gap remains. A high numerical score must never override a critical unresolved issue.

## RE-AUDIT RULES (second and later runs)

- Verify each closure against evidence in the documents, not against a claim that it was fixed.
- Re-run the Plan Red Team on the amended text; a proposed amendment is closed only after re-review.
- Report regressions and genuinely new gaps with justification; do not invent new ones.
- Update the readiness scores and the decision, and record what changed since the previous run.

## FINAL INSTRUCTION

Be critical, independent and evidence-driven. Your job is not to approve the existing plan. Your job is to find everything that could cause EPISODE to fail during development, production, customer onboarding, AI generation, billing or scaling.

Do not start implementation. Complete the audit, document every finding, present the prioritized action plan, and **wait for approval** before making any additional architectural change.
