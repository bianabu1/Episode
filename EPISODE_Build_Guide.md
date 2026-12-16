# EPISODE — Phase-by-Phase Build Guide for Claude Code

*Companion to `blueprint.md` (v1.1 + Parts 25–28), the End-to-End Specification (HTML) and the Master Activation Prompt. Target-state document: every claim about repository state must be verified in Phase 0.*

**Gate G0 and Red Team (decided):** no development starts until the Pre-Development Audit (section 26) and the Plan Red Team review pass with zero open P0 gaps and the owner's written approval. After each phase is implemented, the Code Red Team (section 27) must pass before phase exit. Sections 24 and 25 add the Visual Asset and Reference Manager and the Intelligent Production Router (blueprint v1.3, Parts 36 and 37).

**Language policy (decided):** the interface language is fixed (English) with no language switcher. Multilingual behavior lives in content: briefs and ideas may be written in any language, and content is generated in the requested language and adapted to the target market. See blueprint Part 25.9 and Part 29.5. Where an earlier passage of this guide says otherwise, this policy wins.

**Quality and consistency specifications:** section 17 (Creative Quality & Motion) and section 18 (UI Synchronization & Page-Purpose Design) are part of this guide. They apply to every phase, and the tasks they add are marked in Phases 0, 1, 3, 5, 6, 7 and 12.

## 0. How to use this guide

This guide turns the two authoritative documents into an executable build sequence. It does not replace them. When this guide and a source document disagree, the source document wins and the disagreement is recorded as an ADR.

**Reading order for any agent joining mid-project:** `README.md` → `IMPLEMENTATION_PLAN.md` → `plan.json` → relevant ADRs → this guide's section for the current phase.

**Three rules that override everything else:**

1. No feature is complete until it works end to end: UI → validation → API → authorization → domain logic → persistence/events → workflow/agents → status → audit → tests.
2. No fabricated data, metrics, balances, progress or success states. If a provider is unavailable, show an explicit "unavailable / configuration required" state.
3. Security, tenant isolation and data integrity are never postponed to a later phase.

## 1. Conventions used in every phase

### 1.1 Task IDs

Format: `EP-<phase two digits><sequence two digits>`, e.g. `EP-0203` is the third task of Phase 2. Sub-tasks append a letter (`EP-0203a`). IDs are never reused. Every branch, commit message prefix, PR title and `plan.json` entry carries the ID.

### 1.2 Branches and commits

- `feature/EP-0203-short-name`, `bugfix/EP-0411-short-name`, `infra/EP-0105-short-name`, `docs/EP-0001-short-name`.
- One task, one branch, one PR. No shared long-lived agent branch.
- Commit format: `EP-0203: imperative summary`. Documentation updates ship in the same PR as the change.

### 1.3 Status vocabulary

Two vocabularies exist and must not be mixed:

- **Capability status** (reporting to humans): `NOT_STARTED`, `IN_PROGRESS`, `IMPLEMENTED`, `VERIFIED`, `BLOCKED`.
- **`plan.json` task status:** `not_started`, `in_progress`, `blocked`, `in_review`, `completed`, `cancelled`.

Mapping: `completed` in `plan.json` requires `VERIFIED` evidence. `IMPLEMENTED` means code exists and builds but acceptance evidence is incomplete.

### 1.3.1 Evidence references

Evidence is stored as stable references, never pasted logs: task ID, commit SHA, PR number, CI run ID, test execution ID, scan report ID, deployment ID, approval record ID.

### 1.4 Standard task template

Every task in `IMPLEMENTATION_PLAN.md` uses this template:

- **ID / Title / Phase / Priority (P0–P3)**
- **Owner role** (e.g. Backend Specialist under Platform Engineering Team Leader)
- **Source requirements** (blueprint Part + HTML spec section)
- **Description and scope boundaries** (what is explicitly out of scope)
- **Dependencies** (task IDs) and **parallelizable with**
- **Files/modules expected to change**; **DB changes**; **API changes**
- **Permissions and tenant impact**
- **Failure cases to handle**
- **Test requirements** (unit / integration / contract / E2E / security / accessibility / performance)
- **Acceptance criteria** (testable, binary)
- **Risk level** (low / medium / high) and approval needed
- **Evidence required to mark completed**

### 1.5 Definition of Done (per task)

A task is done only when every applicable item is satisfied, and non-applicable items are explicitly marked N/A with a reason: requirements documented; architecture impact understood; migrations verified; backend and frontend behavior work; authorization and tenant isolation verified; errors, logs and observability exist; unit, integration and relevant E2E tests pass; independent QA verified; security checks pass; code review approved; documentation and `plan.json` updated; GitHub changes traceable; deployment verified where applicable; evidence recorded.

### 1.6 Approval gates (human required)

Production deployment; destructive database operations; production data access; permission or IAM changes; secret rotation; payment/refund operations; major infrastructure changes; irreversible customer-data operations; sensitive exports; publishing to real external accounts. Claude Code may implement, test, open PRs and deploy to authorized non-production environments only.

### 1.7 Role separation that must be enforced technically

| Role | Allowed | Not allowed |
| --- | --- | --- |
| Development agents | Task branches, local/dev environments | Production secrets, merging to protected branches without checks |
| Independent QA | Requirements, API contracts, schemas, test environment, synthetic data | Source code, developer branches, implementation notes, developer test results (during test design) |
| Code Review agent | Source and diffs | Replacing QA verdicts |
| Security | Scans, threat models, findings, release security approval | Being overruled on critical findings without a documented exception |
| Human approver | Production gates | — |

Enforcement uses separate credentials, repository permissions and environments. A prompt instruction is never the control.

## 2. Phase 0 — Repository & Discovery

**Goal:** replace assumptions with verified facts. No application code is written.

**Entry criteria:** all three source documents are present in the repository root (or their location is confirmed by the owner).

### Tasks

**EP-0001 — Repository inventory.** List apps, packages, manifests, lockfiles, migrations, tests, CI workflows, infrastructure definitions, environment templates, documentation and Git history summary. Record languages, framework versions and package managers. Acceptance: an inventory document where every item cites a file path; no item is inferred.

**EP-0002 — Capability classification.** For every module in blueprint Part 2 and every page in the HTML spec page inventory, assign `NOT_STARTED / IN_PROGRESS / IMPLEMENTED / VERIFIED / BLOCKED` with evidence. Acceptance: no capability is classified `IMPLEMENTED` or higher without a test or running-system observation.

**EP-0003 — Requirements traceability matrix.** Columns: requirement ID, source (blueprint Part / HTML section), workspace (Platform Admin / Agency / Client / shared), page, API/domain operation, data entity, permission, workflow or agent, test ID, evidence. Acceptance: every numbered requirement in both documents has a row; unmapped rows are flagged, not deleted.

**EP-0004 — Contradiction and gap register.** Known areas to examine first: the HTML spec's two-domain framing versus the three-workspace model in Parts 26–27; the blueprint's "Platform Super Admin" role names versus Part 26.3 roles; the embedded blueprint snapshot in the HTML versus the standalone `blueprint.md`. Acceptance: each item has impact, options, recommendation and an owner decision requested where security, data, money, architecture or scope is affected.

**EP-0005 — Architecture and security boundary review.** Map current versus required architecture; identify trust boundaries (customer tenant, agency-to-client grant, platform domain, agent runtime, providers); identify data ownership. Acceptance: a boundary diagram plus a list of every place a boundary is crossed and how it is authorized.

**EP-0006 — Open-decision ADRs.** Create draft ADRs for the open decisions listed in the HTML spec section 16 (supported social/ad platforms, payment provider, tiers and credits, provider routing, locales, retention, hierarchy and seats, SLO/RPO/RTO, approval policy, mobile scope, physical schema) plus the decisions this guide adds: tenancy strategy (row-level vs schema-per-tenant), auth provider, frontend framework confirmation, monorepo tooling. Acceptance: each ADR states context, options, recommendation, consequences, owner, approver and review date. None is marked accepted without a human.

**EP-0007 — Project files.** Create root `README.md`, `IMPLEMENTATION_PLAN.md`, `plan.json` and `docs/schemas/plan.schema.json`; validate `plan.json` against the schema in CI. Acceptance: files are populated from EP-0001–EP-0006 findings; a newly started agent can state the current phase and next task from these files alone.

**EP-0007a — Continuity files and run prompts.** Add a `last_checkpoint` field to each task in `plan.json` and its schema, create the `docs/handoffs/` folder with the handoff-note template, and place `EPISODE_Master_Claude_Code_Activation_Prompt.md` and `EPISODE_Resume_Prompt.md` in the repository root. Acceptance: a new session started only with the resume prompt can state the interrupted task, its verified evidence and its next step from the repository alone; a deliberately interrupted task is recovered in a rehearsal without losing work.

**EP-0008 — Test-infrastructure reconnaissance.** Record existing test runners, ports in use, build outputs and CI/machine resource limits, as input to the parallel-execution design in Phase 1. Acceptance: no port ranges are chosen from the blueprint's examples without checking the real environment.

**EP-0009 — Creative capability benchmark (spike).** Run the benchmark in section 17.9 against the candidate generative providers and the candidate motion render engines, outside the product repository, using owner-supplied sandbox credentials. Acceptance: a ranked capability table per content type (including Hebrew and Arabic on-screen text, character consistency and cost per usable second) is attached to an ADR; no customer-facing creative claim is made before it exists. This task does not write application code.

### Exit criteria

Verified repository assessment, architecture assessment, risk register, prioritized backlog, populated project files, draft ADRs for every material open decision, and a list of blocking questions for the owner. **Stop and request owner review before Phase 1.**

### Common failure modes

- Reporting what the documents say should exist as if it exists.
- Silently picking an interpretation for a conflict instead of writing an ADR.
- Starting to "just scaffold" before the owner has reviewed the decisions.

## 3. Phase 1 — Foundation

**Goal:** a repository that builds, runs locally, connects to a database, passes CI, and can run tests in parallel safely.

**Entry criteria:** Phase 0 exit approved; ADRs for framework, monorepo layout, and tenancy strategy accepted.

### Tasks

**EP-0101 — Repository structure.** Create the layout from blueprint Part 7.1, adapted to the accepted ADRs: `apps/` (web, api, admin, workers), `packages/` (database, auth, permissions, and so on), `infrastructure/`, `database/`, `tests/`, `docs/`, `.github/workflows/`. Do not create empty packages for modules that have no code yet; create them when the first task needs them. Acceptance: workspace install and build succeed from a clean clone.

**EP-0102 — Local environment.** `docker-compose.yml` with PostgreSQL and Redis; `.env.example` listing every variable with safe placeholder values; a one-command local bootstrap documented in the README. Acceptance: a new developer reaches a running app following only the README; no real secret exists in any committed file.

**EP-0103 — Backend foundation.** Modular monolith skeleton with strict typing, configuration loading with validation at startup, structured logging with correlation IDs, a typed error model, health and readiness endpoints, graceful shutdown, request timeouts. Acceptance: starting with invalid configuration fails fast with a clear message; logs never contain secrets.

**EP-0104 — Database foundation.** Migration tooling, a migration policy document, connection pooling, a transaction helper, and the first migration (extensions, base conventions: UUID keys, `created_at`, `updated_at`, explicit `organization_id` ownership on tenant tables). Acceptance: migrations apply to an empty database and are re-runnable in CI; the migration policy defines backward-compatibility and rollback expectations.

**EP-0105 — Frontend foundation.** Framework app shell, typed API client (auth expiry, request IDs, timeouts, cancellation, normalized errors), design-token source file, and the route namespaces for the three workspaces and the Platform Admin surface (empty, guarded). Acceptance: the four surfaces are separate route trees with separate layouts; unauthenticated access redirects correctly; no workspace shares navigation code with Platform Admin beyond primitives.

**EP-0105a — Token pipeline, motion tokens and archetype contracts.** Extend the token source file with motion tokens (durations, easing, expressive set) and the two tiers (section 18.4); generate web CSS variables, TypeScript types and a template for mobile, email and report outputs from that single file; add the lint rule that rejects raw colors, spacing, durations and easings in feature code; create the route inventory with required fields for archetype, tier and purpose statement (section 18.3). Acceptance: changing one token changes every generated consumer; a route without a purpose statement fails the build.

**EP-0106 — CI pipeline.** Pipeline stages: install with locked dependencies, lint, type-check, unit tests, build, dependency scan, secret scan, migration validation, `plan.json` schema validation. Acceptance: a deliberately failing test, a planted fake secret and a vulnerable dependency each fail the pipeline in a throwaway branch.

**EP-0107 — Branch protection and PR template.** Protected `main`; required checks; no force-push; PR template with task ID, acceptance criteria, evidence links, risk, rollback notes and a documentation-updated checkbox. Acceptance: direct push to `main` is rejected.

**EP-0108 — Test Run Coordinator and Port Allocation Manager.** Implements blueprint Part 17.4–17.6. Requirements:

- Port ranges come from one documented config file and are validated against the real environment recorded in EP-0008.
- Prefer OS-assigned ephemeral ports; otherwise lease from a range atomically.
- A lease records worker ID, task/run ID, process or container ID, port, host, creation time, heartbeat/expiry and status. A database or file record alone never proves a port is free: verify the OS can bind it, with bounded retries.
- Pass the assigned base URL to tests through environment variables; tests must never assume a fixed port.
- Per-worker isolation: separate database or schema, queue/topic prefix, storage prefix, output directory and test accounts.
- Build once per commit/config, then run isolated preview servers against that immutable artifact; never share a mutable build directory.
- Bounded concurrency from measured CPU, memory, DB connections and provider rate limits.
- Cleanup on success, failure, timeout and cancellation: process-tree termination, stale lease expiry, orphan detection.
- Evidence per run: worker ID, port, build ID, commit SHA, command, timestamps, exit code, logs and artifacts.

Acceptance: **two independent workers run concurrently** with no port, database, output-directory or process conflict, demonstrated by recorded evidence; killing one worker mid-run releases its lease within the configured TTL; any component that cannot run in parallel is documented with the reason.

**EP-0109 — Baseline tests.** One passing unit test, one integration test touching the database, one browser smoke test, all running through the coordinator. Acceptance: tests pass in CI and locally.

### Exit criteria

App runs locally, database connects, build and CI succeed, initial tests pass, branch protection active, parallel-worker demonstration recorded, README commands verified. `plan.json` shows Phase 1 tasks `completed` only with linked CI run IDs.

### Common failure modes

- Hard-coding `localhost:3000` in tests.
- Treating a free-looking port as a lock.
- A CI pipeline that is green because tests were skipped.
- Creating a microservice per module "for the future". The blueprint explicitly forbids this without measurable need.

## 4. Phase 2 — Identity & Multi-Tenancy

**Goal:** server-enforced identity, organizations, roles and tenant isolation. This is the highest-risk foundation; do it before any feature that stores customer data.

**Entry criteria:** Phase 1 exit approved; auth-provider ADR and tenancy-strategy ADR accepted.

### Domain model to settle in ADRs before coding

The documents distinguish four things that must never be conflated:

1. **EPISODE SaaS tenant** — the paying organization (agency or direct brand).
2. **Agency client account** — a business served by an agency; a scoped relationship inside the agency's domain, not automatically a paying tenant.
3. **Direct brand tenant** — a brand that subscribes directly.
4. **Platform domain** — EPISODE's own operations, with separate identities.

Access between an agency and its client is an explicit, revocable grant with scope, role, project/account boundary and audit history. Access is never inferred from an email domain, relationship name or client-supplied tenant ID.

### Tasks

**EP-0201 — Authentication.** Sessions or tokens per the accepted ADR; secure cookie flags; expiry and refresh; password reset; brute-force protection and rate limits; MFA where supported; no tokens in local storage. Acceptance: invalid credentials, expired sessions, token refresh and revoked sessions behave per tests; security headers and CSP are present.

**EP-0202 — Organizations, studios, memberships.** Tables and APIs for organizations (typed: agency or direct brand), studios, teams, users, memberships and invitations. A user may belong to several organizations; every request resolves one active organization and role explicitly. Acceptance: switching organization changes effective permissions; a user cannot act in an organization they merely share an email domain with.

**EP-0203 — RBAC engine.** Roles from blueprint Part 3.2 and Part 26.3, stored as data, with granular permissions evaluated server-side in a single policy layer used by routes, jobs, exports and (later) agent tools. Platform roles live in a separate identity domain from customer roles. Acceptance: a permission matrix test enumerates every role against every protected operation and matches the documented matrix.

**EP-0204 — Tenant isolation.** Implement the accepted strategy (for example row-level security plus mandatory tenant-scoped data-access layer). Isolation must cover API authorization, database access, storage paths and policies, cache keys, background jobs, event messages, logs and — later — agent context. Acceptance: automated cross-tenant tests for each of those surfaces; a query issued without a tenant context fails closed rather than returning all rows.

**EP-0205 — Agency-to-client grants.** Model grants with scope, role, expiry and revocation; client users see only shared deliverables, comments, documents and reports. Acceptance: expired and revoked grants deny access immediately; clients cannot see agency margins, supplier rates, internal notes, staff records, unrelated clients or any Platform Admin surface.

**EP-0206 — Platform Admin access model.** Separate platform identities and roles (Owner, Administrator, Finance, Customer Success/Support, Engineering/DevOps, Security/Auditor, internal agent identities). Sensitive actions require re-authentication, reason capture and an immutable audit record. Support access to a tenant is purpose-bound, time-limited, explicitly authorized and revocable; emergency access requires a reason, expiry and an audit record. Acceptance: no customer identity can reach any platform route, and ordinary support users cannot browse across tenants.

**EP-0207 — Audit log.** Append-only audit events for authentication, role and permission changes, grants, support access, privileged reads of tenant data, and admin actions. Acceptance: audit records cannot be edited or deleted through the application; each includes actor, active organization, action, target, timestamp and correlation ID.

**EP-0208 — Independent QA test design for identity.** QA receives only requirements, API contracts and schemas, then writes black-box tests for IDOR, role escalation, expired grants, cross-tenant access through cache/job/export paths and mass assignment. Acceptance: tests exist before or alongside implementation completion and run against the deployed test environment, not the developer's workspace.

### Exit criteria

Server-enforced permissions; cross-tenant, cross-client and role-escalation tests pass with recorded evidence; security review of the auth and tenancy design completed; audit log operational. Critical security findings block progression.

### Common failure modes

- Trusting a tenant ID sent by the browser.
- Hiding a button instead of enforcing authorization.
- Letting the background-job layer bypass tenant scoping.
- Treating an agency's client as a paying tenant by default.

## 5. Phase 3 — Core SaaS

**Goal:** the main customer workflows work end to end with verified persistence, across the Agency and Client workspaces, with no AI generation yet. AI is added in Phase 4 so that the product skeleton is testable without provider dependencies.

**Entry criteria:** Phase 2 exit approved, including security sign-off on tenant isolation.

### Scope guardrail

The customer product plans, creates, coordinates, approves, publishes and measures marketing and creative work. It is not an ERP, HR/payroll, accounting, procurement, legal-contract or general CRM system. When a requested feature does not directly serve that purpose, prefer an integration, defer it, or record a scope ADR. This guardrail applies to every task below.

### Tasks

**EP-0301 — Application shells.** Customer workspace shell (collapsible sidebar, top bar with organization/studio context, breadcrumbs, notifications, account menu) and separate shells for Agency, Client and Platform Admin surfaces. Acceptance: deep links to inaccessible pages show an access-denied state; unknown routes show a useful not-found page; the organization switcher warns before discarding unsaved work.

**EP-0302 — Design system v1.** Semantic tokens (color roles, typography scale, 4px spacing scale, radii, elevation, motion, breakpoints, z-index layers) as a single token source; a component library with documented anatomy, variants, keyboard behavior and states. Acceptance: all text and meaningful UI meets WCAG 2.2 AA contrast; status is never shown by color alone; `prefers-reduced-motion` is honored; feature components use tokens, not raw values.

**EP-0302a — Motion system, page archetypes and shared concept components.** Implement the standard motion patterns with their reduced-motion versions (section 18.5), the twelve archetype layouts (section 18.2), the status and state registry with badge component (section 18.8), and the concept-parity components (section 18.7). Acceptance: every pattern has a documented reduced-motion behavior and passes the accessibility checks for pausable motion; a status value missing a label, badge or translation fails a test; no concept has two components.

**EP-0303 — Fixed interface language and RTL content rendering.** The interface language is fixed (English); there is no language switcher and no per-user interface language setting (blueprint Part 25.9). Interface wording comes from one central glossary. Content surfaces (previews, overlays, captions, storyboards, script editors, exported reports) render right-to-left and mixed-direction text correctly, with direction applied per content container, font coverage per script and locale-aware dates, numbers and currencies inside content. Acceptance: Hebrew and Arabic content renders correctly in every content surface while the surrounding interface stays unchanged; mixed-direction user content displays safely; no UI string is concatenated in a way that breaks grammar.

**EP-0304 — Brand Brain.** Structured brand profile (positioning, audience, voice, visual identity, products, competitors, approved and prohibited messaging, knowledge documents) with version history. Every extracted fact stores provenance; AI inferences carry a confidence label and are visually distinct from user-verified fields. Acceptance: editing creates a new version; verified and inferred values are separable in the data model, not only in the UI.

**EP-0304a — Brand Style Pack.** Extend Brand Brain with the versioned, human-approved Brand Style Pack from section 17.4: palette roles, typography with Hebrew and Arabic fallbacks, logo rules, art direction, motion principles and audio identity. Acceptance: the pack is delivered to agents by reference; AI-extracted values are marked as inferences until verified; a pack update does not change already-approved assets.

**EP-0304b — Multilingual input and content language model.** Accept briefs, ideas, documents and comments in any language, detect the language, and preserve the original text unchanged. Add `content_language` and `target_locales` to brands, campaigns, series, episodes and assets, and `deliverable_language` to client reports; add per-language voice and glossaries (preferred terms, do-not-translate names, prohibited phrases) to Brand Brain. Acceptance: a brief in one language can request deliverables in another; the original text is never overwritten; language fields are independent of the interface language.

**EP-0305 — Agency client accounts and briefs.** Agency creates client accounts, records authorized contacts, objectives and service scope; briefs can be submitted by the client or created by the agency; the agency reviews, clarifies and converts a brief into a campaign/project. Acceptance: the conversion is a persisted state transition with an audit entry; the client sees only the client-visible fields.

**EP-0306 — Campaigns and projects.** Create/list/search/filter, status, owner, brief, strategy, platforms, budget, duration, approvals; detail page with brief, strategy, assets and performance tabs; unsaved-change protection. Acceptance: server-side validation matches client-side validation; concurrent edits are detected rather than silently overwritten.

**EP-0307 — Asset Library.** Upload through a secure path (type and size validation, malware-scan hook, storage path scoped by tenant), metadata, folders and tags, search, versions, preview, usage-rights and provenance fields, safe archive/delete with confirmation naming the object. Acceptance: a file uploaded by one tenant is unreachable by guessing another tenant's path or signed URL; unsafe file types are rejected server-side.

**EP-0308 — Approvals and comments.** Version-bound approvals (an approval refers to a specific version), comment threads, revision requests, history and notifications. Acceptance: approving version 2 does not approve version 3; every decision is timestamped and attributed.

**EP-0309 — Team and resource view (marketing-focused).** Members, roles, studio assignments, delivery workload for planning. Not HR, not payroll, not employee monitoring. Acceptance: no feature records individual productivity surveillance data.

**EP-0310 — Notifications.** In-app notification model, per-user preferences, delivery state. Email delivery through a provider adapter behind an interface. Acceptance: notifications are tenant-scoped and never leak across organizations; failed delivery is visible.

**EP-0311 — Executive Overview (customer).** Role-scoped KPI cards derived only from persisted data; explain missing data instead of showing zero as if measured. Acceptance: every metric has a definition and a drill-through; empty states explain why and offer a permitted next step.

**EP-0312 — Settings.** Organization profile, studios, users and roles, time zone, regional formats and content-language defaults, notification preferences, security sessions, data retention/export/deletion requests. Acceptance: credential and session revocation invalidate old values immediately and create audit events; secrets are never shown after creation.

**EP-0313 — Direct Brand Workspace.** Implement blueprint Part 27.6. Sign-up asks whether the customer runs a business or an agency; a direct brand gets one organization that is both tenant and brand, with Owner, Editor, Viewer and optional Approver roles, self-approval by default, a guided first campaign, templates, a Brand Brain pre-filled from a website or documents (inferences labeled), progressive disclosure of advanced features, and at most six primary navigation items. Agency client accounts, grants, service scope, change requests and margin views do not exist in this workspace. Acceptance: a direct brand completes its first campaign without meeting any agency-only concept; a terminology audit finds none of those terms; agency-only routes are hidden and refused server-side; usability testing with non-agency users records time to first approved asset; the upgrade path to an agency workspace is defined by ADR.

### Exit criteria

Main workflows (client onboarding → brief → campaign → asset upload → review → approval) work end to end with verified persistence; independent QA evidence exists for each; accessibility and responsive checks pass for the critical flows; no dead controls remain.

### Common failure modes

- Pages that render beautifully over mock data. The spec forbids this; every list must read from the API.
- Client-side permission hiding with no server check.
- Letting scope creep turn the agency workspace into a back-office suite.

## 6. Phase 4 — AI Provider Infrastructure

**Goal:** a provider-agnostic layer through which every AI operation is submitted, tracked, costed and validated, proven with at least one real provider.

**Entry criteria:** Phase 3 exit approved; provider ADRs accepted; the owner has supplied sandbox or production credentials through the approved secret path.

### Verification before any adapter

The candidate providers in blueprint Part 12 (Anthropic, OpenAI, FLUX, Google Veo, Runway, Kling, HeyGen, ElevenLabs) are candidates, not guaranteed capabilities. For each provider the agent must record, from the current official documentation: authentication method, endpoints actually documented, supported operations, rate limits, pricing and units, licensing and usage terms, and availability by region. Do not invent endpoints or capabilities. Unverified items are marked as such in `docs/integrations/PROVIDER_REGISTRY.md`.

### Tasks

**EP-0401 — Provider adapter contract.** Each adapter exposes: provider identity, declared capabilities, request validation, submission, job status, result retrieval, error mapping to the normalized taxonomy, retry classification, usage reporting, cost calculation and cancellation where supported. Acceptance: a contract test suite runs unchanged against every adapter and against a deterministic fake adapter.

**EP-0402 — Model registry and routing.** Registry of providers and models with capability, price version, status and restrictions; routing by task type, quality, latency, availability, price, user preference and provider restriction. Acceptance: the actual provider and model used are recorded on every generation; routing decisions are logged with the reason.

**EP-0403 — Generation job lifecycle.** Persisted job with states: validated, credits reserved, dispatched, awaiting result, output validated, finalized, failed, cancelled. Transient failures retry with exponential backoff and jitter within a bounded attempt count and honor provider retry windows. A timeout after submission is an **unknown outcome** and must be reconciled with the provider before any retry, to avoid double cost or duplicate output. Acceptance: tests cover rate limit, timeout-after-submit, invalid output, duplicate webhook and worker termination mid-job.

**EP-0404 — Credit reservation hook (interface only).** Phase 4 defines the reserve/finalize/release interface and uses a test implementation; the real ledger arrives in Phase 9, but the job lifecycle must already call the interface so that nothing is retrofitted. Acceptance: a failed job releases its eligible reservation in tests.

**EP-0405 — Usage and cost records.** Per operation: provider, model, quantity and units, currency, price version, actual cost where available (labeled estimate otherwise), retry cost, discounts or adjustments, credits charged, customer/organization and task ID. Acceptance: no billable operation exists without a usage record; estimates and actuals are distinguishable in the schema.

**EP-0406 — Output validation and safety.** Format, size and duration checks; content-safety and policy checks appropriate to the provider and use; rejected outputs are quarantined, not discarded silently. Generated text is treated as data and never as authorization or as instructions that can change policy.

**EP-0407 — Async plumbing.** Queues, workers, webhooks with signature verification and idempotency keys, dead-letter handling and a recovery procedure. Acceptance: replaying the same webhook twice produces one state transition; a poisoned message lands in the dead-letter queue with an alert.

**EP-0408 — First real provider verified.** Choose one provider per the ADR (an LLM is the natural first), run a sandbox end-to-end test, record the actual usage and cost, and document known limitations. Acceptance: **at least one provider is verified end to end**, jobs are observable in logs and metrics, and actual usage and cost are recorded.

### Exit criteria

One provider verified; adapter contract suite green; job lifecycle failure paths tested; usage and cost recorded; secrets handled only through the secret manager path.

### Common failure modes

- Coupling feature code directly to a provider SDK.
- Retrying a timed-out video generation blindly and paying twice.
- Logging prompts that contain customer data or credentials.

## 7. Phase 5 — Agent Runtime

**Goal:** a persistent runtime in which agents execute authorized tasks through durable records, with isolation between customer agents and platform agents. Claude Code is the development tool that builds this runtime; it is not the runtime.

**Entry criteria:** Phase 4 exit approved; the RBAC engine can evaluate agent identities.

### Principles

- Agents collaborate through persisted tasks, typed messages, artifacts and events. Hidden conversational context is never the only record of a handoff.
- Permissions are enforced by a policy engine in the execution environment. An agent may propose a tool call; the policy engine decides.
- Customer Operations Agents and Platform Agents have separate identities, execution scopes, context stores, budgets, queues and tool permissions.
- One accountable owner per task. No agent approves its own high-risk action where separation of duties applies.

### Tasks

**EP-0501 — Agent registry.** Agent ID, role, department, version, group (customer or platform), allowed tools, permission scope, input/output schema versions, timeouts, retry policy, cost limit, escalation rules. Acceptance: an agent cannot be activated without a complete contract; versions are immutable once published.

**EP-0501a — Agent identity fields.** The registry record includes display name, group, department color role and identity glyph reference (section 18.6). Acceptance: the Agent Directory, task monitor, replay and approval gates render identity from this record only; customer and platform agents are visually distinct.

**EP-0502 — Task envelope and output envelope.** Implement the envelopes from the End-to-End Specification section 6.2–6.3, including `task_id`, `parent_task_id`, `correlation_id`, `idempotency_key`, tenant and project context, `allowed_tool_ids`, `dependency_task_ids`, `acceptance_criteria`, `budget_limit`, attempt counters, and the output fields (`status`, `structured_output`, `artifact_refs`, `evidence`, `assumptions`, `risks`, `next_actions`, `cost`, `confidence`, `requires_human_approval`, `error`). Acceptance: schema validation rejects malformed envelopes; `next_actions` are typed tasks, not free text.

**EP-0503 — Agent state machine.** `REGISTERED → AVAILABLE → ASSIGNED → RUNNING → WAITING_TOOL / WAITING_DEPENDENCY / WAITING_APPROVAL → COMPLETED`, with `RETRY_PENDING`, `BLOCKED`, `FAILED`, `CANCEL_REQUESTED`, `CANCELLED`, `DISABLED`. Availability is not completion. Acceptance: illegal transitions are rejected and logged.

**EP-0504 — Orchestrator service.** Classifies an intent, checks policy, builds a dependency graph, assigns one accountable Team Leader, advances the graph as results arrive, and escalates blockers. It may not override security or approval policy and holds no unrestricted permissions. Acceptance: a task whose dependency has not completed never starts; circular dependencies are detected at plan time.

**EP-0505 — Team Leaders and specialists.** Implement the departments needed by the first workflows (Creative, Production, Marketing first; others added as their phases arrive) with decomposition, assignment, review and structured revision requests. Acceptance: a Team Leader can reject output with a typed change request and the specialist is re-run with the history attached.

**EP-0506 — Context service.** Task-scoped context retrieved on demand rather than one enormous system prompt; memory categories (system, architecture, department, task, historical, risk, decision, customer) each with owner, source, timestamp, classification and access policy. Acceptance: a test proves an agent in tenant A cannot retrieve tenant B context through search, cache, vector index or tool output.

**EP-0507 — Tool registry and policy engine.** Registered tools with schemas, required permissions, risk level and approval requirements; every call is evaluated against deterministic policy rules, never against model output. Acceptance: calling an unregistered or unauthorized tool fails and is audited; prompt-injection test cases embedded in documents cannot widen permissions.

**EP-0508 — Human approval gates.** Approval requests as persisted records with approver role, expiry and version binding; the agent enters `WAITING_APPROVAL` and resumes only on a recorded approval. Acceptance: autonomy levels from blueprint Part 5.6 are encoded as policy: autonomous, approval-required, restricted.

**EP-0509 — Execution records, replay and cost limits.** Persist every event (start, context load, tool call, decision, output, error, retry, completion) with secrets and sensitive content redacted, per-task and per-tenant cost accounting, timeouts and cancellation. Acceptance: a completed task can be replayed from records alone; exceeding a cost limit stops the task and escalates.

**EP-0510 — Isolation of agent groups.** Separate queues, credentials, storage prefixes, vector indexes and logs for customer versus platform agents; no platform agent inherits a customer's credentials or reads customer content outside an authorized, audited support workflow. Acceptance: negative tests prove the separation.

### Exit criteria

An authorized task executes end to end through Orchestrator, Team Leader and specialist; failures and retries are recorded; tenant isolation holds for agent context; the replay of a run is reconstructable from persisted data.

### Common failure modes

- Treating the system prompt as the permission model.
- Agents handing off through free-form chat that is never stored.
- Reusing one worker pool and credential set for both agent groups.

## 8. Phase 6 — Creative Production

**Goal:** a real brief-to-production workflow in which agents produce strategy, series, scripts, storyboards and media, linked to tasks, credits and approvals.

**Entry criteria:** Phases 4 and 5 exit approved.

### Tasks

**EP-0601 — Strategy workflow.** Market Research, Brand Strategy and Campaign Strategy agents produce versioned outputs; the Creative Team Leader resolves inconsistencies; the human owner approves. Acceptance: each output cites its sources and flags assumptions; research claims are traceable to retrievable references.

**EP-0602 — Series and Episodes.** Hierarchical series → episode navigation, characters, continuity notes, scripts and storyboards with version history and approval history. Acceptance: editing a script creates a version and invalidates dependent approvals.

**EP-0603 — AI Creative Studio UI.** Prompt/brief editor, generation settings, credit and cost estimate shown before submission, persistent job progress, cancel and retry rules, output comparison and an explicit save-to-library action. Never invent a percentage where the provider cannot report progress. Acceptance: queued, running, completed, failed and awaiting-approval are visibly distinct.

**EP-0604 — Media production agents.** Image, video, voice, avatar, audio, editing, rendering and localization agents built on the provider layer, each validated against current provider documentation before enabling. Capabilities that cannot be verified remain disabled behind feature flags with an explicit "configuration required" state.

**EP-0604a — Multilingual adaptation pipeline.** Localization agents adapt content to each target market (tone, idiom, cultural references, units, currency, date and number conventions) using the per-language Brand Brain voice and glossary, with literal translation only as an explicit option. Per-language review policy and a visible "machine-adapted, not reviewed" label where no reviewer exists. Acceptance: only language and content-type combinations verified in the EP-0009 benchmark are offered; seeded tests catch wrong-direction text, missing glyphs and glossary violations.

**EP-0605 — Media QA.** Automated checks (format, duration, resolution, safety) plus a human review step before assets enter the library as approved. Acceptance: failed checks produce structured findings and a re-generation option.

**EP-0606 — Failure recovery scenarios.** Implement and test End-to-End Scenario B (failed video generation): rate limit, retry window honored, retry exhaustion, reservation release, replay evidence. Acceptance: the scenario is an automated test, not a manual walkthrough.

**EP-0607 — Provenance and rights.** Each generated asset stores provider, model, prompt reference, parameters, cost and usage-rights metadata. Acceptance: any asset can be traced to the task and run that created it.

**EP-0608 — Content-type catalogue.** Implement the catalogue in section 17.2 as registry data with production path, editability and mandatory checks per type; unverified types stay behind feature flags. Acceptance: the Creative Studio offers only types whose path is verified.

**EP-0609 — Deterministic motion engine and templates.** Build the Tier B render engine behind the adapter contract, with a first template set (animated post and story, kinetic text, lower third, logo sting, end card) driven by the Brand Style Pack. Choose the engine by ADR from the EP-0009 benchmark. Acceptance: a customer changes a headline and re-renders without new generation credits; brand-critical elements are never generated; RTL text renders correctly.

**EP-0610 — Hybrid assembly and edit decision list.** Compose Tier A footage into Tier B templates, store a versioned edit decision list, and deliver the minimum editor scope in section 17.7. Acceptance: the same project exports in the platform aspect ratios; rendering is a background job with the standard lifecycle and credit handling.

**EP-0611 — Quality rubric, gates and calibration.** Implement the three-layer gate in section 17.5, including configurable thresholds, attempt and credit caps, quarantine of rejected outputs, and the human-scored calibration set. Acceptance: seeded bad assets (wrong logo, off-brand color, clipped audio, frozen frames) are caught; agent scores are shown as advisory if calibration is weak.

**EP-0612 — Characters, continuity and avatar consent.** Implement the character bible and continuity checks (section 17.6) and the consent and rights records for avatars and voices (section 17.8). Acceptance: generation of a likeness or cloned voice is blocked without a valid consent record; continuity drift is flagged for human review; limitations are shown honestly in the UI.

### Exit criteria

A real brief produces versioned strategy, scripts and at least one verified media asset; assets are linked to tasks and costs; failures are recoverable; human approvals are enforced between stages.

### Common failure modes

- Enabling a provider capability because the documentation of a different provider mentioned it.
- Allowing client approval to substitute for publishing permission. Approval and authorization to publish are different things.
- Using customer content to improve prompts or models across tenants. That requires an explicit lawful basis and is off by default.

## 9. Phase 7 — Workflow & Collaboration

**Goal:** a versioned workflow engine that respects dependencies and approvals, plus the collaboration surfaces that sit on top of it.

**Entry criteria:** Phase 6 exit approved.

### Tasks

**EP-0701 — Workflow definition model.** A workflow is a versioned directed graph. Each node declares type, schema, owner, dependencies, timeout, retry rule, idempotency declaration, approval rule, compensation and observability metadata. Published versions are immutable; edits create a new version. Acceptance: cycles are rejected at save time; a running execution stays pinned to the version it started on.

**EP-0702 — Execution engine.** A node may run only when every required predecessor is complete, required approvals exist, policy allows the action, and its budget or resource reservation succeeds. Retries use exponential backoff with jitter and never repeat a non-idempotent external side effect without reconciliation. Acceptance: tests for partial failure, cancellation mid-graph, and resume after worker restart.

**EP-0703 — Workflow builder UI.** Accessible node editor with keyboard alternatives, zoom and pan, validation errors, save/version/publish lifecycle and execution history. A list or table alternative to the graph is mandatory for accessibility. Acceptance: every editing operation is reachable without a pointer; touch support or an explicit compact view-only mode exists on small screens.

**EP-0704 — Templates.** Workflow templates for the standard delivery lifecycle (brief → campaign → production → review → approval → publishing → reporting) and agency SOP templates. Acceptance: a template instantiated in tenant A cannot be read or modified by tenant B.

**EP-0705 — Content calendar.** Calendar and list views, timezone clarity, channel filters, draft/scheduled/published/failed states, collision warnings, reschedule confirmation. Acceptance: all times are stored in UTC and displayed in the explicit timezone of the viewer or channel; a reschedule of a published item is refused.

**EP-0706 — Service scope and change requests (agency).** Agreed deliverables, revision allowance where contractually configured, out-of-scope requests, estimate and approval, audit trail. This is marketing-service scope tracking, not contract or legal management. Acceptance: an out-of-scope request creates a change request that must be approved before dependent work starts.

**EP-0707 — External collaborators.** Scoped project access for outside creative vendors with expiry and asset restrictions. Acceptance: access expires automatically; a collaborator cannot enumerate other projects or clients.

**EP-0708 — Collaboration notifications.** Mentions, assignments, approval requests, deadline reminders, with per-user preferences. Acceptance: delivery state is visible; no notification includes content the recipient is not authorized to see.

**EP-0709 — Quality and art-director gate nodes.** Add the media quality gate and the art-director approval as standard workflow node types (sections 17.5 and 18.2, Review archetype). Acceptance: a workflow cannot deliver a client-facing asset past a quality gate that is configured as required, and the decision is bound to the asset version.

### Exit criteria

Multi-step workflows respect dependencies and approval gates; End-to-End Scenario A can be run up to the publishing step with real persisted state.

### Common failure modes

- Mutating a published workflow in place, breaking running executions.
- Calendar logic that stores local times.
- Treating a comment thread as an approval.

## 10. Phase 8 — Publishing & Analytics

**Goal:** at least one supported publishing integration tested end to end with proper authorization, and traceable metrics.

**Entry criteria:** Phase 7 exit approved; the owner has completed developer-app registration and any required platform reviews for the chosen platform.

### Verification first

Meta, Instagram, Facebook, TikTok, YouTube and Google Ads are candidate platforms. For each one the agent verifies from current official documentation which operations the API actually supports, required permissions and review processes, rate limits, token lifetimes and policy limits. Nothing is declared supported until verified. Features the API does not allow are shown as limitations in the UI, not hidden.

### Tasks

**EP-0801 — OAuth connection framework.** Least-privilege scopes, secure token storage in the secret manager or encrypted at rest, refresh and revocation handling, connection-health monitoring, and clear re-authorization states. Acceptance: a revoked or expired token moves the connection to a visible "needs attention" state and blocks publishing; tokens never appear in logs.

**EP-0802 — Publishing pipeline.** Content validation against platform rules, approval check, publishing identity check, idempotent submission, status reconciliation. A timeout after submission is an unknown outcome: reconcile with the platform before any retry, so that a post is never duplicated. Acceptance: tests for missing approval, expired OAuth, API rejection, duplicate request and partial failure.

**EP-0803 — Publishing Center UI.** Connected-account status, content preview, platform-specific validation messages, scheduled and published history, failure explanation, safe retry. Acceptance: client approval of content does not enable publishing by itself; only an authorized publishing identity can submit.

**EP-0804 — Metrics ingestion.** Pull permitted metrics (views, impressions, engagement, clicks, CTR, leads, conversions where available) with source, retrieval time and freshness labels. Acceptance: metrics the platform does not provide are absent with an explanation, never estimated silently.

**EP-0805 — Analytics Center.** Metric definitions, date ranges, comparisons, export permissions, empty and partial-data states; no unsupported causal claims. AI insights must cite the data they rest on and state attribution caveats. Acceptance: every chart has a text alternative and a data source label.

**EP-0806 — Ad budget handling.** Customer ad budgets are tracked separately from EPISODE revenue and costs. Material budget increases require human approval. Pause or stop automation exists only where explicitly authorized and supported by the platform API. Acceptance: no code path changes an ad budget without a recorded approval.

### Exit criteria

One integration verified end to end in a sandbox or test account, with authorization and traceable metrics; no real-account publishing without the owner's explicit approval.

### Common failure modes

- Assuming one platform's capabilities apply to another.
- Resubmitting after a timeout and double-posting.
- Showing a friendly success state before the platform confirms.

## 11. Phase 9 — Billing & Financial Intelligence

**Goal:** idempotent payments, a consistent immutable credit ledger, recorded costs and reconciliation. Money-moving code receives the strictest review in the project.

**Entry criteria:** Phase 8 exit approved; payment-provider and pricing ADRs accepted by the owner; sandbox accounts available.

### Tasks

**EP-0901 — Payment provider integration.** Web subscriptions through the provider selected in the ADR (Paddle is the candidate in the blueprint), iOS and Android purchases through the store-mandated mechanisms where digital goods are sold. Verify current policies, eligibility, tax and regional requirements. Use hosted or tokenized flows; never store raw card data. Acceptance: sandbox purchase, renewal, failure, cancellation and refund each produce the correct state.

**EP-0902 — Webhook handling.** Signature verification, idempotency keys, tolerance for duplicate and out-of-order delivery, a dead-letter path, replay tooling. Acceptance: replaying every webhook type twice and shuffling their order leaves entitlements and balances correct.

**EP-0903 — Subscriptions and entitlements.** Plans, add-ons, trials, status lifecycle, unified entitlements across web and mobile channels, no double charging. Acceptance: an entitlement can be recomputed from subscription events alone.

**EP-0904 — Credit ledger.** Immutable, append-only ledger with explicit events: grant, reserve, consume, release, expire, refund, adjustment. Each entry holds transaction ID, customer and organization IDs, type, amount, related operation, timestamp, status and idempotency key. Subscription credits and purchased credits are tracked separately. Balances are derived, never edited. Acceptance: concurrent spending cannot create a negative balance; a duplicate request cannot deduct twice; a failed generation reconciles to a released reservation.

**EP-0905 — Wire the ledger into the job lifecycle.** Replace the Phase 4 test implementation with the real reserve/finalize/release flow. Acceptance: every billable operation has a ledger trail and a usage and cost record that agree.

**EP-0906 — Cost tracking and reconciliation.** Provider costs, infrastructure costs and payment fees with price versions; reconciliation against provider usage exports and payment-provider settlements; estimates labeled separately from finalized amounts. Acceptance: a reconciliation report lists unmatched records and is reviewed by a human before month-end figures are published.

**EP-0907 — Platform Financial Intelligence (Platform Admin).** MRR and ARR where billing data supports them, churn, credit sales and consumption, margins by plan and customer, budget thresholds and anomaly alerts. Every metric has a definition, source records and a drill-through. Do not claim accounting-grade profit when source data is incomplete. Acceptance: no metric is shown without its definition and freshness timestamp.

**EP-0908 — Customer-facing Billing & Credits.** Plan, invoices, payment state, credit ledger and usage detail; clear separation of purchased, granted and expiring credits. The balance shown is always the server's, never computed client-side. Acceptance: the ledger view reconciles exactly to the displayed balance.

**EP-0909 — Agency delivery finance.** Project and client delivery costs, AI usage, external vendor costs and estimated margin when source data exists. Kept separate from EPISODE's own ledgers and from client ad spend, and never visible to the agency's clients. Acceptance: negative tests show a client user cannot reach any margin or supplier-rate field.

### Exit criteria

Idempotent transactions, consistent credits, recorded costs and reconciliation, all with test evidence; security review of payment and ledger code completed; a human approves anything that touches real money.

### Common failure modes

- Updating a balance column in place instead of appending ledger events.
- Assuming webhooks arrive once and in order.
- Mixing EPISODE revenue, agency revenue and client ad spend in one report.

## 12. Phase 10 — Customer Intelligence

**Goal:** governed customer insights with provenance, access control and a correction path.

**Entry criteria:** Phase 9 exit approved; retention, consent and training-use ADRs accepted.

### Tasks

**EP-1001 — Insight data model.** Each insight records source, confidence, observed time, expiry, verification status, organization ownership, classification, visibility and consent or other lawful basis, evidence reference, and agent and model version. Raw events, verified facts and AI inferences are stored distinctly. Acceptance: an inference cannot be displayed as a verified fact.

**EP-1002 — Profiles, usage, health and segments.** Profile domains, usage adoption, health indicators, feedback, churn signals and segments computed from persisted events. Acceptance: each indicator documents its formula and inputs.

**EP-1003 — Customer-visible correction.** Customers can view and correct eligible profile fields and request deletion where applicable. Acceptance: a correction creates an audit entry and propagates to dependent insights.

**EP-1004 — Aggregate privacy controls.** Aggregated insights never reveal another customer's private campaigns or assets; private content is not used for cross-customer reuse or model training without a documented lawful basis, transparent disclosure and opt-out handling. Acceptance: a test dataset with planted identifiable content proves it cannot surface in another tenant's insights.

### Exit criteria

Provenance and access controls verified, isolation tests pass, and review and correction capability works.

## 13. Phase 11 — Command Center (Platform Admin)

**Goal:** the owner's operating environment, built on real persisted data. It lives on a separate privileged application surface with its own navigation, authorization policy, audit scope and environment indicator.

**Entry criteria:** Phase 10 exit approved.

### Tasks

**EP-1101 — Owner Executive Overview.** Revenue, subscriptions, credit sales and consumption, provider and infrastructure spend, margin indicators, incidents, queue depth, release status and pending owner approvals. Acceptance: every figure traces to persisted records; no sample figures are ever displayed as live.

**EP-1102 — SaaS tenant management.** Trial, activation, plan change, suspension, cancellation, reactivation and offboarding. Organization types (agency, direct brand) are kept distinct from agency client accounts. Acceptance: offboarding follows the retention and deletion policy and produces evidence.

**EP-1103 — Time-bound support access.** Purpose-bound, time-limited, revocable access to a tenant, preferably approved by the customer; break-glass access needs a reason, elevated approval where configured, expiry and an immutable record. Acceptance: privileged reads of tenant data are audited, and access expires without manual cleanup.

**EP-1104 — Agent directory, live task monitor and replay.** Identity, role, health, permissions and cost limits; chronological replay with redacted tool details; dependency graph with blocked-task, critical-path and cycle detection plus an accessible table alternative. Acceptance: nothing implies an agent has access it does not have.

**EP-1105 — Evidence-based progress.** Progress is derived from approved requirements, test plans, commits, pull requests, passed builds, scans, reviews, merges and verified deployments. Estimated progress is displayed apart from verified completion, and an agent's self-reported percentage is never treated as proof. Acceptance: a task with no linked evidence cannot display as verified.

**EP-1106 — GitHub, CI and PR integration.** Webhooks and synchronization of repositories, branches, PRs, reviews, workflow runs and checks. GitHub remains the source of truth for code; the Command Center is the source of truth for operational state, linked by stable IDs. Acceptance: reconciliation detects and reports drift between `plan.json`, GitHub and recorded evidence.

**EP-1107 — QA, security and release centers.** QA Center shows requirements, test plans and black-box evidence without exposing source code; Security Center shows findings with severity, scope, owner, remediation and accepted-risk expiry; Release Management shows gates and approvals. Acceptance: critical findings visibly block release readiness.

**EP-1108 — Infrastructure, costs, ADRs, audit.** Infrastructure health, AI usage and cost, architecture decision records and the audit log viewer, each with environment labels and last-updated timestamps. Acceptance: production-impacting controls require permission checks plus confirmation or approval flows and do not bypass infrastructure IAM.

**EP-1109 — Platform operations agents.** Implement the catalogue in blueprint Part 26.5 (billing and invoicing, quotes, customer email, collections, refunds and credits, support triage, onboarding, reconciliation and accounting export, customer health, provider cost monitor, privacy requests, incident communications, owner digest), each as a Platform Agent with its own identity, versioned contract and permission manifest. Add agents one at a time. Acceptance: each agent starts in draft-only mode and cannot exceed its manifest; none shares memory, queues or credentials with customer agents.

**EP-1110 — Communication and financial-document controls.** Implement blueprint Part 26.6: inbound email and attachments handled as untrusted data, send modes per message category, recipient and outbound-content scanning, human-owned authority limits (price book, discounts, refund thresholds, send rates), sequential immutable financial documents with credit-note corrections, human takeover from a shared inbox, quality sampling, a per-agent kill switch and a global pause-all-outbound mode. Decide by ADR whether the payment provider issues invoices as merchant of record or EPISODE issues its own, and integrate with accounting or e-invoicing services instead of building accounting. Acceptance: prompt-injection tests through email and attachments cannot change recipients, amounts or permissions; an issued document cannot be edited; the emergency stop halts all outbound within seconds.

**EP-1111 — Staff capability model and two-person rule.** Implement blueprint Part 26.7: capability-based permissions bundled into editable roles, no staff access to payment instrument data, time-limited reason-captured support sessions, two-person approval for refunds above threshold, price-book changes, credit adjustments, role changes, agent autonomy changes and data deletion (with an audited owner override while the team is small), mandatory MFA, joiner, mover and leaver flows with immediate revocation, access reviews, and approved-only bulk exports. Acceptance: independent QA proves role boundaries and negative access cases; revoking a staff member ends their sessions at once; agents cannot hold human approvals.

### Exit criteria

Real execution data, synchronized GitHub and CI state, traceable agents and evidence-based progress, with role-boundary and negative-access QA evidence.

## 14. Phase 12 — Hardening & Production

**Goal:** pass the release gates and prove recoverability before the first customer touches production.

**Entry criteria:** Phase 11 exit approved.

### Tasks

**EP-1201 — Environments.** Separate GCP projects for Development, Staging and Production, each with isolated IAM, databases, secrets, queues, storage, provider credentials and observability, defined as Terraform with reviewed plans. Acceptance: no credential from a lower environment works in a higher one.

**EP-1202 — Immutable artifact promotion.** Build one container image per commit, store it in Artifact Registry, and promote the same digest through development, staging and production, injecting configuration and secrets at runtime. Acceptance: a digest comparison proves the deployed image equals the tested one.

**EP-1203 — Security testing.** Dependency and secret scans, static analysis, API and authorization tests, tenant-isolation and upload tests, infrastructure review, and a qualified external penetration test. Acceptance: critical findings are fixed, or covered by an authorized and documented exception with an expiry.

**EP-1204 — Load and resilience testing.** Load tests against agreed budgets; failure drills for provider outage, database interruption, queue failure, duplicate webhooks, storage failure, worker termination and deployment failure. Acceptance: every drill has a recorded outcome and, where needed, a fix.

**EP-1205 — Backup, restore and disaster recovery.** Backups, a tested restore, documented RPO and RTO from the SLO ADR, and a rollback plan that accounts for the fact that code rollback does not reverse database changes. Acceptance: a restore is performed in a non-production environment and the evidence is stored.

**EP-1206 — Observability and on-call.** Structured logs, metrics, traces, uptime checks, alerts, cost monitoring and an incident-response runbook. Acceptance: an injected failure produces an alert that reaches a human.

**EP-1207 — Release governance.** Encode the release lifecycle (see section 16) in the Command Center and CI. Acceptance: a production deployment cannot start without the recorded human approval.

**EP-1208 — Creative quality and UI consistency release gates.** Add to the release checklist: the creative gates in section 17.12 (seeded bad-asset tests, benchmark ADR current) and the enforcement checks in section 18.9 (token drift, route purpose statements, visual regression per archetype and tier, motion performance budget, status registry coverage). Acceptance: a release with a failing creative or consistency gate cannot be approved without a documented exception.

### Exit criteria

Critical findings resolved, gates pass, recovery tested, production explicitly approved by an authorized human.

## 15. Phase 13 — Mobile & Scale

**Goal:** supported mobile flows and measured scalability.

**Entry criteria:** Phase 12 exit approved; mobile-scope ADR accepted.

### Tasks

**EP-1301 — Mobile app scope and architecture.** Confirm from the ADR which flows ship first (for example review and approval, notifications, asset viewing) and which remain web-only; share API clients and permission logic with the web app. Acceptance: every mobile flow has the same server-side authorization as its web counterpart.

**EP-1302 — Mobile authentication and notifications.** Secure token storage in platform keystores, push notifications without sensitive content in the payload, session revocation. Acceptance: a revoked session stops working on mobile within the documented interval.

**EP-1303 — In-app purchase integration.** Apple and Google billing where digital goods are sold, mapped into the same entitlement model. Acceptance: an entitlement purchased on one channel is honored on the others without double charging.

**EP-1304 — Performance and scalability.** Measure first, then optimize: route load times, interaction responsiveness, bundle size, queue wait time, database load, worker utilization and cost per generation. Acceptance: each optimization cites the measurement that justified it.

### Exit criteria

Supported mobile flows work end to end within the defined performance budgets.

## 16. Cross-cutting appendices

### 16.1 Release lifecycle

`CREATED → SPECIFICATION_APPROVED → TESTS_DESIGNED → DEVELOPMENT → CODE_REVIEW → TEST_EXECUTION → BUG_FIX → REGRESSION → SECURITY_APPROVAL → RELEASE_APPROVAL → DEPLOYMENT → DEPLOYMENT_VERIFICATION → COMPLETED`

Apply risk-based policy: low-risk changes may skip expensive steps, but only according to a written policy, never ad hoc. Before release require approved requirements, required tests, code review, resolved critical security findings, validated migrations, reviewed infrastructure changes, a documented rollback or recovery plan and the required approvals. After release run health checks, smoke tests, a logs and metrics review, and store the deployment record and evidence.

### 16.2 Parallelism map

Phases may overlap only when interfaces are stable. Safe overlaps: frontend foundation with backend foundation once API contracts are versioned; QA test design with implementation; Phase 6 creative workflows with early Phase 7 workflow-engine work; documentation with everything. Not safe to overlap: tenant isolation with any feature that stores customer data; billing with anything that spends credits before the ledger exists; publishing with any unverified platform assumption.

### 16.3 Per-session checklist for Claude Code

At the start: read `README.md`, `IMPLEMENTATION_PLAN.md`, `plan.json`, relevant ADRs; inspect Git status, current branch, last commit and task evidence; reconcile `plan.json` with GitHub and CI. During: update the task's status, owner, dependencies, blockers and evidence on meaningful change, using an atomic update validated against the schema and never overwriting another agent's concurrent edit. At the end: record the actual status, the commit, PR, build and test references, changed files, unresolved issues and the next action. Detailed reasoning and logs belong in task records, not in `plan.json`.

### 16.4 Decisions that need the owner before specific phases

| Decision | Needed before |
| --- | --- |
| Framework, monorepo layout, tenancy strategy, auth provider | Phase 1 and 2 |
| Content languages and per-language review policy (interface stays English) | Phase 3 |
| LLM, image, video, voice provider routing and fallbacks | Phase 4 and 6 |
| Approval policy by customer tier and action risk | Phase 5 |
| Supported social and ad platforms | Phase 8 |
| Payment provider, tiers, included credits, expiry, refunds | Phase 9 |
| Retention, deletion, export, consent and training use | Phase 10 |
| SLOs, RPO and RTO, regions | Phase 12 |
| Mobile scope and sequencing | Phase 13 |
| Creative benchmark results, content-type catalogue, motion render engine | Phase 0 (EP-0009), before Phase 4 and 6 |
| Product brand direction, agent identity style, agency white-label scope (section 18.10) | Phase 3 (design system v1) |
| Avatar, voice and synthetic-media policy, consent flow and disclosure labels | Phase 6 |
| Merchant-of-record versus own invoicing, accounting or e-invoicing integration, tax configuration with the accountant | Phase 9, before EP-1110 |
| Send modes, discount and refund thresholds, two-person rule and owner-override policy for platform operations agents and staff | Phase 11 |
| Direct brand workspace: roles, defaults, upgrade path to agency | Phase 3 (EP-0313) |

### 16.5 What this guide deliberately does not do

It does not fix physical database schemas, exact API paths, framework versions or vendor choices. Those depend on Phase 0 findings and owner decisions, and they are recorded as ADRs. It does not claim that any capability exists today. It does not authorize production access, payments, publishing to real accounts or destructive operations; each of those requires the explicit human approvals listed in section 1.6.

## 17. Creative Quality & Motion Specification

EPISODE sells marketing output, and marketing is judged by how it looks and moves. This section makes visual quality, animation and brand polish first-class, testable requirements instead of a by-product of whichever provider is called. It extends blueprint Part 5 (Production agents), Part 12 (providers) and the Phase 6 tasks, and it is consumed by the UI specification in section 18.

### 17.1 Two kinds of motion, kept separate

1. **Motion as a product (customer output):** videos, animated posts, motion graphics, avatar presenters. Covered here.
2. **Motion in the interface:** transitions, progress, feedback inside EPISODE itself. Covered in section 18.5.

They share brand principles (pace, easing character) but have different pipelines, budgets and tests.

### 17.2 Content-type catalogue

Every content type EPISODE can produce is declared once, with its production path, editability and checks. A type is not offered to customers until its path is verified (17.9).

| Content type | Production path | Editable after render | Mandatory quality checks |
| --- | --- | --- | --- |
| Short-form video (Reels, TikTok, Shorts) | Generative clips + deterministic overlay | Yes, via edit decision list | Resolution, fps, duration, safe zones, caption legibility, loudness |
| Animated social posts and stories | Deterministic template motion | Yes, text, colors, media swap | Brand colors, font, legibility, platform spec |
| Motion graphics (kinetic text, lower thirds, transitions) | Deterministic template motion | Yes | Timing, contrast, RTL correctness |
| Animated logo and brand stings | Deterministic template from brand assets | Yes | Logo integrity, clear-space, color accuracy |
| Product and explainer animation (2D) | Hybrid: generated illustration frames + deterministic motion | Partly | Style consistency, readability, pacing |
| Avatar presenter video | Avatar provider + deterministic captions and branding | Script and captions | Lip-sync, likeness consent, disclosure label |
| Series episodes | Generative clips + character references + deterministic assembly | Yes | Continuity checks (17.6) |
| Animated and static ads (banners, carousels) | Deterministic template | Yes | Platform size matrix, text-to-image ratio rules where applicable |
| Audio (voice, music, sound design) | Voice and licensed-audio providers | Mix levels | Loudness, clipping, licensing metadata |

The catalogue is data in the model registry. Adding a type means adding its row, its checks and its template set, in the same PR.

### 17.3 Three production tiers

The central design decision: **do not rely on generative video alone.** Generative models are impressive but unpredictable on brand details such as exact logos, fonts, colors and on-screen text. EPISODE therefore composes three tiers.

| Tier | What it does | Strength | Weakness |
| --- | --- | --- | --- |
| A. Generative | Provider models create footage, images, voices, avatars | Rich, novel visuals | Inconsistent on brand specifics and text; cost and latency vary |
| B. Deterministic motion | A render engine animates templates from structured data (brand colors, fonts, logo, copy, media) | Pixel-exact brand fidelity, editable, cheap, repeatable | Less novel; needs good templates |
| C. Hybrid | Tier A footage inside Tier B templates: captions, logo, call to action, transitions, end cards | Best of both; the default for finished deliverables | More moving parts |

Rules:

- Brand-critical elements (logo, exact text, prices, legal lines, calls to action) are always Tier B, never generated.
- Tier B is rendered server-side from a versioned project description, so a customer can change a headline and re-render without re-generating footage or paying generation credits again.
- The render engine is behind the same adapter contract as providers. Candidate technologies (programmatic video rendering, vector animation formats, FFmpeg pipelines) are candidates only: evaluate and record the choice in an ADR after a benchmark (17.9).

### 17.4 Art direction as data

Quality needs a shared definition of "good for this brand". Brand Brain produces a versioned **Brand Style Pack** that every creative task receives through the context service:

- Palette with usage roles, typography with fallbacks (including Hebrew and Arabic faces), logo variants and clear-space rules.
- Visual style references and a short written art direction (mood, lighting, composition, what to avoid).
- **Motion principles:** pace, easing character, transition vocabulary, typical shot length, energy level.
- Voice, tone and approved and prohibited messaging.
- Audio identity: music mood, sonic logo if any.
- Do and don't examples approved by a human.

The Style Pack is human-approved. AI-extracted values are labeled as inferences until a person verifies them. Agents receive the pack by reference, so a pack update propagates to new tasks and never silently rewrites approved assets.

### 17.5 Quality rubric and gates

Media Quality is more than a format check. Each deliverable passes three layers.

1. **Automated technical checks (deterministic):** resolution, aspect ratio, fps, duration, codec, file size, loudness, clipping, black or frozen frames, caption timing and legibility, safe zones per platform, brand color and logo presence where detectable, forbidden-content checks.
2. **Agent assessment (Media Quality Agent):** scores against a rubric with a short written justification: brand fit, visual quality, motion smoothness, message clarity, platform fit, text accuracy, rights and licensing. Output is a structured finding list, not a verdict by itself.
3. **Human art-director review:** required before the first delivery to a client, and for any asset below the agreed confidence threshold. The reviewer can approve, request a revision with typed feedback, or reject.

Gate rules:

- Thresholds are configuration per content type, and stored with the asset's evidence.
- An agent score is never proof of quality. It routes work, it does not approve it.
- Each regeneration attempt has a credit and attempt cap. When the cap is hit the task escalates to a human, with the findings attached.
- Rejected outputs are quarantined with the reason so that prompts and templates can be improved.
- The rubric is calibrated: a held-out set of human-scored samples checks that agent scores correlate with human judgment, and the correlation is recorded. If it is weak, the agent score is displayed as advisory only.

### 17.6 Characters and continuity

Series and episodes require a character that looks the same in every scene. This is hard and provider-dependent, so the spec states the mechanism and the honest limit.

- A **character bible** per series: name, role, appearance description, reference images, voice, wardrobe, forbidden changes. Versioned and approved.
- Generation tasks receive the bible and reference images, and use provider features for reference conditioning, seeds or character consistency **only where verified in the provider documentation and in the benchmark**.
- A continuity check compares new shots to the references (automated similarity signals where available, always plus human review for a series).
- Where a provider cannot hold a character, the fallback is a Tier B approach (illustrated or animated character assets rendered from fixed artwork) or a documented limitation on the series format.
- The UI never promises perfect continuity. It shows the check results and lets the reviewer flag drift.

### 17.7 Editor and timeline scope

A timeline component exists in the UI specification, but its behavior was not defined. The minimum viable editor is:

| Capability | Included first | Later |
| --- | --- | --- |
| Trim, split, reorder clips | Yes |  |
| Text overlays and captions (auto-generated, human-editable) | Yes |  |
| Voice, music and sound-effect tracks with levels | Yes |  |
| Brand template apply and swap | Yes |  |
| Aspect-ratio variants from one project | Yes |  |
| Preview at reduced quality, final server render | Yes |  |
| Version history and compare | Yes |  |
| Keyframe animation editing, color grading, multi-layer compositing |  | Later |

The editor edits a non-destructive **edit decision list** (JSON, schema-validated, versioned). Rendering is a background job with the same lifecycle, credit reservation and failure handling as generation. Customers never receive a destructive overwrite of a source clip.

### 17.8 Avatars and synthetic media

- Presenter avatars (candidate: HeyGen, subject to verification) require a **consent and rights record**: whose likeness, scope, duration, revocation. No avatar of a real person is created without documented consent from that person.
- Synthetic media carries disclosure metadata and, where a platform or law requires it, a visible label. Verify current platform policies and applicable regulations before enabling; do not assume.
- Voice cloning follows the same consent rule.
- Avatar and voice assets are tenant-owned, stored in tenant-scoped paths, and excluded from cross-customer reuse or training by default.
- Visual identity of agents and users inside the UI is a separate matter, covered in section 18.6.

### 17.9 Provider and engine benchmark before commitment

Quality depends on external models, and EPISODE cannot exceed what they deliver. So quality is measured before features are promised.

- **Benchmark brief set:** 10 to 20 representative briefs across content types, languages (including Hebrew and Arabic text on screen) and industries, approved by the owner.
- **Scoring:** each output scored by the rubric in 17.5 by a human panel, with cost, latency, failure rate and number of attempts per usable output.
- **Key metric:** cost per usable second of video, and cost per approved asset, not price per generation.
- **Output:** a ranked capability table per provider and content type, recorded in an ADR, which drives routing, feature flags and customer-facing claims.
- The benchmark is repeated when a provider ships a new model, and before enabling any new content type.

This runs as a spike in Phase 0 (EP-0009) and again as a gate in Phase 4 and Phase 6.

### 17.10 Performance feedback loop

Analytics should teach the system what works. With attribution caveats, Analytics links creative attributes (style, length, hook type, template, avatar versus footage) to measured performance and surfaces observations to the Marketing and Creative Team Leaders as **hypotheses**, not conclusions. Findings are tenant-private and never used across customers without a documented lawful basis.

### 17.11 Where this specification plugs into the rest of the system

Synchronization is explicit, so nothing is built twice or inconsistently.

| System area | What it must consume or provide |
| --- | --- |
| Brand Brain (Phase 3) | Owns the Brand Style Pack and motion principles |
| Model registry and adapters (Phase 4) | Declare which content types and tiers each provider supports, behind feature flags |
| Credits and cost (Phase 4, 9) | Estimate and charge by tier; Tier B re-renders cost compute, not generation credits |
| Agent Runtime (Phase 5) | Media Quality, Motion Design and Editing agents with versioned contracts and tools |
| Workflow engine (Phase 7) | Quality gate and art-director approval are standard node types |
| Asset Library (Phase 3) | Stores edit decision list, style pack version, rubric scores, consent and rights records |
| Publishing (Phase 8) | Validates platform specs and disclosure labels before submission |
| Localization | Content in each target language is adapted to the market, not only translated; text overlays re-render in each language with correct direction for Hebrew and Arabic; the interface language is unchanged |
| Analytics (Phase 8) | Feeds the performance feedback loop |
| UI (section 18) | Creative surfaces use the expressive tier, with previews, motion and media-first layouts |

### 17.12 Acceptance criteria

1. Every content type in the catalogue has a verified production path, template set where applicable, quality checks and an owner.
2. Brand-critical elements are never produced by a generative tier in any shipped template.
3. A customer can change text or colors on a Tier B asset and re-render without new generation credits.
4. The quality rubric exists, thresholds are configured, and the agent-to-human calibration is recorded.
5. The benchmark ADR exists and the UI only offers capabilities it supports.
6. Consent and rights records block avatar and voice generation when missing.
7. Independent QA verifies the gates with seeded bad assets (wrong logo, off-brand color, clipped audio, frozen frames, missing consent).

## 18. UI Synchronization & Page-Purpose Design Specification

EPISODE has one design language, applied differently per page according to what the page is for. A creative studio should feel expressive and media-first; a billing ledger should feel calm and exact; the Command Center should feel dense and operational. All of them are built from the same tokens, components and rules, so the product stays coherent. This section extends blueprint Part 25 and the HTML specification page inventory, and it consumes section 17.

### 18.1 One source of truth, one direction of flow

```
Design tokens (single source file)
   → component library (variants, states)
      → interaction patterns (forms, jobs, approvals, empty and error states)
         → page archetypes (section 18.2)
            → pages (each with a purpose statement, section 18.3)
```

Rules:

- Nothing is styled outside this chain. A page may select an archetype and a tier, never invent its own colors, spacing or motion.
- The token source file generates every consumer: web CSS variables, TypeScript types, mobile tokens, email templates, exported PDF and report templates, and the Command Center. One change, one pipeline.
- The design system is versioned with a changelog. A breaking change needs an ADR and a migration note.
- CI enforces it (18.9): no raw hex values, no ad-hoc durations or easings, no page without a page spec.

### 18.2 Page archetypes

An archetype fixes layout logic, density, primary components and motion character. Every route is assigned exactly one.

| Archetype | What the page is for | Typical pages | Layout and emphasis | Density | Motion character |
| --- | --- | --- | --- | --- | --- |
| Overview | See state at a glance, find the next action | Executive Overview (customer and owner), Agency overview | KPI tiles, trend context, activity, next actions | Medium | Subtle: number and chart reveal, no looping |
| Studio | Make creative things | AI Creative Studio, script and storyboard editing | Large media canvas, parameter panel, job rail, cost estimate | Low to medium | Expressive: generation reveal, smooth preview, scrubbing |
| Gallery | Browse and choose media | Asset Library, series and episode browser | Media-first grid, hover preview, rich metadata drawer | Low | Expressive: muted autoplay preview, fluid layout changes |
| Pipeline | Move work through stages | Campaigns board, briefs queue, approvals queue, task monitor | Columns or ordered lists, status, owner, due dates | Medium to high | Functional: reorder, move, status change |
| Canvas | Build structure visually | Workflow builder, dependency graph, timeline editor | Pan and zoom surface, inspector, mini-map, list alternative | High | Functional: smooth pan and zoom, snap feedback |
| Review | Judge one deliverable and decide | Client review, art-director review, approval | Focus mode, large preview, versions side by side, comment rail, decision bar | Low | Calm: crossfade between versions, decision confirmation |
| Schedule | Plan in time | Content calendar, delivery timeline | Calendar and list views, channel filters, collision warnings | Medium | Functional: drag feedback, reschedule confirmation |
| Report | Understand performance | Analytics Center, client reports, financial dashboards | Charts with definitions, comparisons, freshness labels, narrative summary | Medium | Subtle: staged chart reveal, reduced-motion safe |
| Ledger | Audit exact records | Billing and credits, financial intelligence, audit logs, invoices | Tables, filters, exports, totals, drill-through | High | Minimal: no decorative motion |
| Settings | Configure and secure | Organization, users, integrations, security | Grouped forms, inline validation, save or cancel | Medium | Minimal |
| Live activity | Watch real-time work | Agent directory, live task monitor, replay | Timeline, state indicators, staleness indicator, redaction markers | High | Functional: live updates with clear last-updated time |
| Guided flow | Get started or complete a multi-step task | Onboarding, brief intake, campaign creation wizard | Stepper, one decision per step, progress, save and resume | Low | Gentle: step transitions, success moment |

A new page that fits no archetype is a signal to add one by ADR, not to freestyle.

### 18.3 Page purpose statement

Every route has a short, mandatory design brief in `docs/frontend/ROUTE_AND_PAGE_SPEC.md`, written before the page is built and reviewed by Design/UX:

| Field | Content |
| --- | --- |
| Purpose | One sentence: what the page exists to help the user do |
| Primary user and job | Role and the single task they arrive to complete |
| Archetype and tier | From 18.2 and 18.4 |
| Primary action | The one action the layout must make obvious |
| Tone | Expressive, neutral or precise, matched to the activity |
| Key states | Loading, empty, partial, error, success, awaiting approval |
| Motion allowances | Which patterns from 18.5 the page uses |
| Data and permissions | Source, freshness, required permission |
| Acceptance tests | Component, E2E, accessibility, visual regression |

A page is not accepted if its layout contradicts its purpose statement: for example, a review page that buries the preview, or a ledger page with decorative animation.

### 18.4 Two tiers from the same system

Tiers change token values, not components, so the product never splits into two designs.

|  | Expressive tier | Operational tier |
| --- | --- | --- |
| Used by | Studio, Gallery, Review, Guided flow, client-facing reports and review pages, onboarding | Ledger, Settings, Live activity, Command Center, audit |
| Media scale | Large, immersive | Small, functional |
| Density | Generous spacing | Compact |
| Motion set | Expressive durations and richer patterns | Minimal set, status feedback only |
| Typography | Display styles allowed for headings | Text-forward, tabular numerals |
| Theme | Customer-configurable light or dark | Same themes, more restrained accents |

Client-facing pages are the customer's showroom and use the expressive tier. Whether agencies may brand client workspaces (a white-label layer over tokens) is an open decision (18.10).

### 18.5 Interface motion system

Purpose: motion orients, confirms and shows progress. It never delays work and never replaces text.

**Tokens:** durations (instant, short, medium, long, plus an expressive set), easing curves (standard, enter, exit, spring-like for expressive only), distance and scale limits. Single source, per 18.1.

**Standard patterns** (each documented with when to use, tokens, and its reduced-motion version):

| Pattern | Use | Reduced-motion version |
| --- | --- | --- |
| Page and panel enter | Route and drawer changes | Instant or short fade |
| List reorder and insert | Pipeline, calendar, library | Instant reposition |
| Skeleton to content | Known layouts only | Instant swap |
| Success and decision confirmation | Approval, save, publish | Static confirmation text and icon |
| Job progress | Generation, render, upload | Determinate bar if measurable, otherwise indeterminate text state. Never an invented percentage |
| Media reveal | Generated asset arrives | Crossfade or instant |
| Version compare | Review | Instant toggle |
| Live update | Command Center | Brief highlight, plus last-updated time |

**Expressive additions** (expressive tier only): muted autoplay previews on hover or focus, smooth timeline scrubbing, staged chart reveal, character and brand moments in onboarding.

**Constraints:**

- Animate only compositor-friendly properties (transform, opacity) wherever possible; layout-shifting animation is avoided.
- Target a smooth frame rate on an agreed reference device. The performance budget is measured, not assumed.
- Respect `prefers-reduced-motion` everywhere, and offer an in-app motion setting that overrides the system default downward.
- Any moving content that starts automatically and lasts longer than five seconds is pausable. Autoplay video is muted by default. No autoplay audio.
- Status is never conveyed by motion or color alone.
- No fabricated progress, activity or "live" effects: motion reflects real state.
- Loading and empty states are designed for each archetype, not left as spinners.

### 18.6 Visual identity of agents and users in the interface

This resolves the avatar gap in the earlier specification.

**Agents.** The agent registry is the single source. Each agent record carries display name, role, department, group (customer or platform), an identity glyph or illustration reference, and a department color role from the tokens. The UI renders agent identity cards, replay events and task cards from that record. Nothing is hard-coded in components, so a new agent appears consistently everywhere (Agent Directory, task monitor, replay, dependency graph, approval gates, notifications).

- **State ring or indicator** shows availability and task state with an icon and text label, not color alone. A subtle "working" motion exists only where it reflects a real running task, and has a reduced-motion form.
- **Customer agents and platform agents are visually distinct** and never appear on the same surface by accident.
- The identity style (illustrated characters, abstract glyphs, or monograms) is an open decision (18.10), because it shapes brand perception. Default recommendation: a consistent abstract glyph system with department colors, which scales to dozens of agents and avoids inconsistent character art.

**Users and organizations.** Initials fallback always works. Optional uploaded image goes through the same upload validation as assets, in a tenant-scoped path, with a cropped square variant. Third-party avatar lookups are not used, to avoid leaking member identities. Every avatar has an accessible name or is marked decorative.

**Synthetic presenters** (section 17.8) are creative output, not UI identity, and are kept separate in code and data.

### 18.7 Concept parity: the same concept looks and behaves the same everywhere

One component per concept, used by every workspace and by web and mobile.

| Concept | Single component | Used in |
| --- | --- | --- |
| Status badge | Status registry badge (18.8) | Campaigns, jobs, approvals, agents, publishing, tickets |
| Approval panel | Version-bound approval component | Agency review, client review, workflow gates, Command Center releases |
| Cost and credit estimate | Estimate component with confirm step | Creative Studio, workflow runs, regeneration, exports |
| Job progress | Job card | Generation, render, upload, export, publish |
| Asset thumbnail and preview | Media component with rights and provenance badge | Library, studio, review, reports |
| Empty, error and access-denied states | State templates | Every route |
| Confirmation of destructive action | Named-object confirmation dialog | Everywhere |
| Agent identity | Agent identity card | Directory, monitor, replay, graph, approvals |
| Data freshness label | Freshness component | Analytics, finance, Command Center |
| Comment thread | Comment rail | Review, briefs, tasks, documents |

Before a new component is built, the catalogue is checked. A near-duplicate is merged or extended, not copied.

### 18.8 Cross-system synchronization mechanisms

The interface is only as consistent as the contracts under it.

1. **Status and state registry.** Every status set (campaign, workflow, job, approval, agent, publishing, subscription, ticket) is defined once as a typed enum with its allowed transitions, shared by database constraints, API schemas, agent contracts and UI labels and badges. A status cannot exist in one layer without being in the registry.
2. **Glossary.** One source for product terms (organization, studio, agency client, brand, workspace, credit) in the single interface language (English). The same word means the same thing in UI, emails, exports, agent messages and documentation. Per-brand content glossaries are separate data and never change interface terms.
3. **Shared design-token pipeline** (18.1) for web, mobile, email and exported documents.
4. **Shared validation schemas.** Forms and APIs use the same schema definitions, so a rule changes in one place.
5. **Permission-aware components.** Components read capabilities from the shared permission layer, so a hidden or disabled control always matches the server rule, while the server remains authoritative.
6. **Contract tests for UI-to-API.** The UI client is generated or checked against the versioned API contract; drift fails CI.
7. **Cross-surface parity checks.** The same flow is tested in Agency, Client and mobile where it exists, with a documented list of intentional differences.
8. **Event naming consistency.** Analytics and audit events follow one naming convention, so UI telemetry, audit and replay can be joined.

### 18.9 Enforcement and evidence

| Check | Mechanism |
| --- | --- |
| No raw colors, spacing, durations or easings in feature code | Lint rule plus CI failure |
| Token drift between web, mobile and templates | Generated artifacts compared in CI |
| Every route has a purpose statement, archetype and tier | Route inventory check fails the build if missing |
| Visual regression per archetype and tier, light and dark, with LTR and RTL content samples | Screenshot comparison at the agreed viewport matrix, with reviewed diffs |
| Accessibility, including reduced motion and pausable motion | Automated checks plus manual keyboard and screen-reader pass on critical flows |
| Motion performance budget | Measured on the reference device, trend recorded |
| Status registry coverage | Test that every enum value has a label, badge and glossary entry |
| Page-purpose review | Design/UX sign-off recorded on the PR |

### 18.10 Open decisions (to become ADRs)

| Decision | Options | Recommendation to evaluate |
| --- | --- | --- |
| Agent identity style | Illustrated characters, abstract glyphs, monograms | Abstract glyph system with department colors |
| Agency white-label of client workspaces | None, logo and color only, full token override | Logo and accent color first, within contrast limits |
| Motion library and render engine for interface and product motion | Evaluate after benchmark | Decide from measured performance and accessibility support |
| Brand direction of the product itself (palette, type, tone) | Owner to approve proposed defaults in Part 25 | Approve before Phase 3 design system v1 |
| Reduced-motion default for expressive tier | Follow system, or tone down further | Follow system, with an in-app override |

### 18.11 Acceptance criteria

1. Every route has a purpose statement, one archetype and one tier, and its layout matches them.
2. Creative pages are visibly richer than operational pages without leaving the shared token set.
3. A token change propagates to web, mobile, email and report templates without manual edits.
4. No status, term or concept is defined twice; the registry and catalogue checks pass.
5. Motion meets the constraints in 18.5, including reduced-motion behavior, pausability and no invented progress.
6. Agent identity renders identically in every surface from the registry record.
7. Independent QA and Design/UX confirm purpose-fit per archetype with recorded evidence.

## 19. Assurance coverage map and added tasks

This section implements blueprint Part 31. The principle: a reviewer agent is not coverage. A check exists only when it has an asset in scope, a method, an owner, a frequency, evidence and either a gate or an alert. Deterministic tools come first, AI agents analyze and prioritize, humans approve high-risk decisions and accept risk.

### 19.1 Cross-cutting assurance functions

| Function | Covers | Runs |
| --- | --- | --- |
| Security (blueprint 6.3) | Architecture, identity, tenant isolation, API, AI, data, infrastructure, release approval | Every change, nightly, before release |
| Independent QA (6.2) | Running-system behavior, permissions, isolation, regression | Per feature, nightly, before release |
| Architecture Review (6.4) | Boundaries, data integrity, cost, technical debt | Per significant change, quarterly |
| Code Review | Pull requests | Every pull request |
| Agent behavior evaluation (new) | The platform's own agents, including injection and escalation tests | Every agent, prompt, tool or model change; weekly |
| Provider and platform change watch (new) | External APIs, policies, pricing, model behavior | Nightly |
| Supply-chain assurance (new) | Dependencies, licenses, images, provenance | Every build, nightly |
| Documentation and plan drift (new) | `plan.json`, ADRs, docs, routes, API contracts, status registry versus reality | Nightly |
| Privacy and retention verification | Retention, deletion, data map | Weekly sampling, quarterly review |
| Reliability and incidents | SLOs, incidents, drills | Continuous, scheduled drills |
| Financial integrity | Ledger, reconciliation, invoices, costs | Daily, month-end |

The full coverage map (area, checks, default frequency, gate or alert) is blueprint Part 31.3. Frequencies are defaults to confirm with the Security Team Leader and store as configuration.

### 19.2 Added tasks

**EP-0110 (Phase 1) — Assurance foundations.** Findings tracker that development cannot edit or close, SBOM generation per build, dependency version-age and license policy, secret and dependency scans wired as gates (extends EP-0106). Acceptance: a seeded vulnerable dependency and a planted secret each produce a finding and fail the build.

**EP-0509a (Phase 5) — Agent evaluation harness.** Evaluation suites per agent version: golden tasks plus adversarial cases (prompt injection through email, documents and web content; permission escalation; secret and cross-tenant extraction; budget overrun). Suites run on prompt, tool, model, provider or context changes and block promotion on failure. Acceptance: a seeded injection that succeeds in a test agent blocks its promotion; scores are stored per agent version.

**EP-1209 (Phase 11) — Coverage map and Assurance Center.** Store the coverage map as configuration, show coverage percentage, evidence age, open findings by severity and known blind spots in the Command Center from real data. Acceptance: a row without evidence inside its frequency shows as uncovered, never as green.

**EP-1210 (Phase 8, expanded in Phase 12) — Provider and platform change watch.** Dependency register with documentation, version, terms, pricing and rate-limit baselines; scheduled comparison; nightly contract tests in staging; findings with impact analysis; feature flag to disable a capability. Acceptance: a seeded documentation change and a failing contract test both raise findings and disable the capability.

**EP-1211 (Phase 12) — Privacy and retention verification.** Data map, retention and deletion jobs, sampling across databases, storage, search and vector indexes, caches, logs and backups per policy, and tracking of data-subject requests to completion. Acceptance: a deletion request is verified across every store with recorded evidence.

**EP-1212 (Phase 12) — Drift reconciliation job.** Nightly comparison of `plan.json`, GitHub, CI, ADRs, route inventory, API contracts, status registry and docs; unbacked statuses are downgraded in the Command Center. Acceptance: a seeded mismatch is reported with an owner.

**EP-1213 (Phase 12) — Incident process and drills.** Severity levels, incident owner, runbooks, post-incident reviews feeding the backlog, and scheduled drills: restore, provider outage, secret rotation, simulated tenant-isolation breach, poisoned agent message, and the outbound emergency stop. Acceptance: each drill has a recorded result and any fix it exposed.

**EP-1214 (before production approval) — Human assurance schedule.** Schedule an external penetration test, accountant review of invoicing and tax, and legal and privacy counsel review of terms, data protection and synthetic-media rules, each with an owner and date. Acceptance: no production approval is granted while any of these is unscheduled.

### 19.3 Independence rules to enforce technically

Assurance agents use read-focused scoped credentials, cannot change production, and cannot approve fixes to their own findings. Findings close only after independent retest. Assurance evidence is stored separately from development claims. Exceptions need a named approver and an expiry date.

### 19.4 Honest limits

AI agents can miss issues. Every assurance report states its coverage, the age of its evidence and its known blind spots. A green result means no findings within the stated coverage, not that the system is secure.

## 20. In-app Guide Assistant (action guide bot)

This section implements blueprint Part 32. The Guide Assistant is a bot inside EPISODE that tells users how to do things and walks them through tasks. There are two audiences on one engine: the **Customer Guide** (Agency, Client and Direct Brand workspaces) and the **Staff Guide** (Platform Admin). It is separate from the Onboarding Assistant, which is a Platform Agent that follows up with new customers for the owner.

### 20.1 Rules that shape every task

- **Grounded:** answers come only from versioned product knowledge and cite their source article. With no source, the bot says it does not know and offers a person.
- **Permission-aware:** retrieval is filtered by workspace type, role, plan and feature flags before generation. Direct brands never see agency-only articles; customers never see staff runbooks.
- **Safe by default:** levels L0 (answer) and L1 (navigate, highlight, prefill drafts) ship first. L2 (assisted low-risk action after explicit confirmation) is added later by ADR. The bot **never** approves, pays, refunds, publishes, deletes, exports or changes permissions; it opens the screen and explains.
- **Language:** the interface stays English. The bot understands any language and replies in the user's language, quoting interface labels exactly as shown. Confirm by ADR.
- **Honest:** it never claims an action succeeded unless the API confirmed it, and never invents features, limits or prices.

### 20.2 Tasks

**EP-0314 (Phase 3) — Guide foundations without AI.** Add stable `data-guide-id` identifiers to controls and register them in the route inventory; build the knowledge-article pipeline from page specs, the permission matrix, the status registry, the glossary and the error-code catalogue, with audience tags and versions; ship the help button, the "Guide me" entry on every page, and static article search. Acceptance: every route has a purpose statement, a guide article and registered control IDs, and a changed page spec without a reviewed article fails CI.

**EP-0511 (Phase 5) — Guide service, levels L0 and L1.** Implement the Guide as a module of the Agent Runtime with a published permission manifest: audience-filtered retrieval, answer composer through the provider adapters, action planner, policy engine, and the typed UI intent bridge (`navigate`, `highlight`, `prefill`, `open_dialog`). Acceptance: the bot can emit only intents that exist in the registry and that the user may use; no path exists for the never-by-bot actions; every answer cites a source.

**EP-0512 (Phase 5) — Guide evaluation suite.** Extend the agent evaluation harness (EP-0509a) with guide-specific cases: invented features, permission leakage, cross-tenant probes, prompt injection through page content and uploads, outdated steps after a UI change, and requests to perform never-by-bot actions. Acceptance: a failing suite blocks release of the Guide.

**EP-0513 (Phase 3 and 6 surfaces) — Guide interface.** Bottom sheet on mobile, side panel on desktop, command-palette entry, answer feedback, "show me" highlighting, and agent identity from the registry. Follows blueprint Part 30: keyboard operable, screen-reader friendly, reduced-motion safe. Acceptance: accessibility and mobile checks pass; the interface language is unchanged by the bot's reply language.

**EP-0514 (Phase 7) — Escalation and learning loop.** "Talk to a person" creates a ticket with a conversation summary and the user's consent, routed to Support Triage; unanswered and low-rated questions feed a documentation backlog; transcripts are tenant-scoped, minimal, user-visible, deletable and redacted. Acceptance: tickets arrive with a summary only after consent; deleting a transcript follows the retention policy.

**EP-1112 (Phase 11) — Staff Guide and Guide metrics.** A separate index of runbooks (two-person refund rule, support sessions, agent pause and takeover, outbound emergency stop, incident response, access reviews, release approvals) available only to Platform roles, with audited conversations, plus Command Center metrics: answered with a cited article, resolved without a human, wrong-answer reports, escalations and top unanswered topics. Acceptance: a customer cannot retrieve any staff article; the Staff Guide never performs an approval.

**EP-1113 (Phase 12) — Guide release gates.** Add the guide evaluation suite, the article-coverage check and the drift report for stale or orphaned articles to the release checklist (blueprint Parts 31 and 32.12). Acceptance: a release with a failing guide gate cannot be approved without a documented exception.

**L2 assisted actions (later, by ADR).** Create-a-draft actions only, after explicit confirmation, through the normal API under the user's permissions, with the same never-by-bot exclusions.

### 20.3 Decisions needed from the owner

| Decision | Recommendation to evaluate | Needed before |
| --- | --- | --- |
| Reply language rule | The user's language, quoting interface labels exactly | EP-0511 |
| L2 assisted actions in the first release | Ship L0 and L1 first | Phase 5 exit |
| Who owns knowledge articles | Agent drafts, a named human approves | EP-0314 |
| Human support channel | Decide with Platform Operations | EP-0514 |

## 21. Access and onboarding scenario map

This section implements blueprint Part 33. The rule: **map every scenario before choosing any flow or solution.** Each scenario is described across eight dimensions (initiator, payer and data owner, people and roles, identity and verification, first value, connections and imports, legal acceptances, support and lifecycle). The owner then marks each scenario as release 1, later or out.

### 21.1 Scenario families

| Family | Scenarios |
| --- | --- |
| A. EPISODE company side | P1 owner alone; P2 small team; P3 larger team with separated duties; P4 external professionals (accountant, counsel, penetration tester, contractors); P5 support contractors who may reach tenant content |
| B. Direct brands | B1 solo founder; B2 small team; B3 brand with external freelancers; B4 creator or influencer; B5 several brands under one payer; B6 enterprise (departments, SSO, security review) |
| C. Agency ecosystem | C1 solo agency; C2 small agency; C3 large agency with studios; C4 white-label agency; C5a to C5d agency clients (single approver, small team, several brands, departments with approval chains); C6 client of several agencies; C7 person working in several organizations; C8 agency importing existing clients and assets |
| D. Special access | S1 mobile-only approver; S2 reseller or referral partner; S3 shared or role-based accounts |
| E. Before becoming a customer | F1 demo request; F2 self-serve trial; F3 sales-assisted setup; F4 invite-only beta or waitlist; F5 returning customer |
| F. Lifecycle transitions | G1 trial to paid; G2 plan change; G3 direct brand becomes an agency; G4 client leaves an agency and goes direct; G5 client changes agency; G6 ownership transfer; G7 merge or split; G8 suspension, cancellation, export, deletion; G9 member joins, moves, leaves |
| G. Non-human actors | H1 platform agents; H2 customer-facing agents; H3 Guide Assistant; H4 integrations, API keys, webhooks, OAuth connections |
| H. Platform setup | I1 first-time bootstrap; I2 test and synthetic tenants; I3 owner emergency recovery |

The full scenario by dimension matrix and the list of open cross-scenario questions are in blueprint Part 33.4 and 33.5.

### 21.2 Tasks

**EP-0010 (Phase 0) — Onboarding scope decision.** Review the scenario map with the owner and mark every scenario release 1, later or out, with reasons. Acceptance: an ADR stores the decision; every release-1 scenario has all eight dimensions filled and every open cell has an owner and date; scenarios marked later have their data-model implications checked.

**EP-0209 (Phase 2) — Invitation engine and organization lifecycle.** Invitations with role templates and expiry, organization types, multi-organization membership with an explicit active organization, ownership transfer and succession, organization merge and split rules. Acceptance: tests for expired invitations, a person in several organizations, owner departure, and an agency-to-client ownership transfer with audit.

**EP-0210 (Phase 2) — Verification and acceptance records.** Email and organization verification as decided by ADR, versioned consent and terms acceptance records, and recovery flows including owner emergency recovery. Acceptance: acceptance is recorded per version and person; recovery cannot bypass MFA without a documented human process.

**EP-0315 (Phase 3) — Onboarding checklist engine.** Per-scenario checklists with progress, stall detection and a hand-off to the Onboarding Assistant and Guide Assistant. Acceptance: a stalled onboarding raises a signal within the configured time; checklists differ for direct brands, agencies and agency clients without exposing the other models' concepts.

**EP-0316 (Phase 3) — Trial, plan lifecycle and import.** Trial states with cost caps (blueprint Part 35), conversion to paid, plan changes, and import tooling for existing clients and assets with rights and ownership metadata. Acceptance: a trial cannot exceed its cost cap; an import records provenance and ownership.

**EP-1114 (Phase 11) — Onboarding analytics.** Time to first value and stall points per scenario in the Command Center. Acceptance: each release-1 scenario has a measured funnel from real events.

### 21.3 Decisions needed from the owner

Sign-in methods and recovery; organization verification rules; trial policy and payment at sign-up; who owns client data when an agency relationship ends; whether one identity may hold both agency-client and direct-brand access; white-label scope; seat and hierarchy model; SSO tiers; direct billing of an agency's client; import scope; reseller program; and the release-1 scenario set.

## 22. EPISODE mail and identity

This section implements blueprint Part 34. Every employee has an EPISODE mailbox and every platform agent has an EPISODE address bound to its agent ID. Having an address does not mean an agent may send external mail; sending follows blueprint Part 26.6.

### 22.1 Address types

| Type | Pattern | Notes |
| --- | --- | --- |
| Staff | first.last at the primary domain | Created at onboarding, removed at offboarding |
| Role or shared | support, billing, privacy, security, abuse, legal, partners, hello | Shared inbox with assignment and history |
| Agent | agent-slug on a dedicated agents subdomain | Bound to the agent ID, never reassigned, display name shows it is an AI agent |
| Product notifications | notifications on a separate sending subdomain | Transactional only, isolated reputation |

### 22.2 Rules that shape every task

- DMARC enforcing, with SPF and DKIM, on every sending domain; separate sending identities for staff, agents and product mail.
- No agent has a mailbox password. Agents use scoped, rotating credentials held by the runtime.
- Inbound mail is untrusted data. Matching to a customer uses the verified sender and thread. No account-changing action happens because of an email alone.
- Every agent message carries identity and an AI-assistance disclosure line, with a human takeover route, rate limits and a kill switch.
- Architecture option (evaluate, do not assume): every agent a licensed mailbox, or agent addresses routed through an EPISODE Mail Service, or a hybrid. Staff mail uses a commercial mail suite; product mail uses a transactional email service; all candidates are verified before adoption.

### 22.3 Tasks

**EP-0111 (Phase 1) — Domain and mail authentication foundation.** Owner purchases and verifies the domain; configure the subdomain plan, SPF, DKIM, DMARC with reporting, and transport security. Acceptance: authentication passes for every sending identity; DMARC moves to enforcement after monitoring.

**EP-0211 (Phase 2) — Staff mailbox provisioning.** Mailbox creation, group and shared-inbox membership, MFA, and removal tied to the staff joiner, mover and leaver flow (EP-1111). Acceptance: leaving staff lose mail access immediately and their mail is routed to a named person for a defined period with audit.

**EP-0311 (Phase 3) — Product notification mail.** Separate sending service for invitations, verification, approvals, receipts and security notices, in the fixed interface language, with delivery tracking and bounce handling. Acceptance: notifications never include content the recipient cannot access; bounce and complaint rates are monitored.

**EP-0515 (Phase 5) — Agent mail identity and EPISODE Mail Service.** Address allocation bound to the agent registry, inbound routing into tasks and tickets, an outbound sending API with the correct identity per agent, send modes and authority limits, and prompt-injection handling for inbound mail. Acceptance: seeded spoofed and injected emails cannot change recipients, amounts or permissions; a retired agent's address is reserved and auto-replies with the successor.

**EP-1115 (Phase 11) — Mail Center.** Volume, deliverability, bounces, complaints, DMARC summaries, queue, per-agent send limits, quarantine, redacted agent inbox viewer and kill-switch controls. Acceptance: pausing one agent or all outbound mail takes effect within seconds.

**EP-1116 (Phase 12) — Mail retention and privacy.** Retention per mailbox type, legal hold, accountant export, and inclusion of mail stores in deletion verification. Acceptance: a deletion request is verified across mail stores; the owner-access and employee-monitoring policy is approved by counsel.

### 22.4 Decisions needed from the owner

Primary domain and subdomain plan; mail suite for staff; agent address model; shared inbox and ticketing tool; AI disclosure wording by market; retention and monitoring policy; and whether customer-facing agents may ever send external mail (recommendation to evaluate: product notifications only).

## 23. Financial Intelligence Center and loss prevention

This section implements blueprint Part 35. The goal: EPISODE knows the true cost of every operation before it runs and after it finishes, so growth never creates hidden losses.

### 23.1 Principles

1. No unmetered cost: every costed operation has a cost record, an owner and, above a threshold, an estimate before it runs.
2. Estimate, check, approve, then run.
3. Honest numbers: estimates are ranges with confidence; allocations are labeled; nothing is claimed as accounting-grade profit when source data is incomplete.
4. Limits are enforced by the policy engine, not by agent judgment. Agents monitor, alert and propose; humans change limits.

### 23.2 What the Center measures

| Measure | Detail |
| --- | --- |
| Real cost of every image and video generation | Per provider, model, version and unit price |
| Cost of every agent run and workflow run | Tokens, tool calls, total across tasks |
| Cost of retries and failed generations | Classified by cause; who absorbs it is a policy matrix |
| Infrastructure and storage cost | Direct where measurable, otherwise allocated with documented keys |
| Credits consumed versus revenue | Cost per credit, breakage, expiry, trial credits as acquisition cost |
| Profitability | By customer, plan and usage type; heavy-user detection; margin floor alerts |
| Forecast before an expensive task | Low, expected and high estimate; credit check; approval if over budget |

### 23.3 The pre-run flow

Before 100 videos are produced, the Cost Estimator returns a range using current price versions and historical retry and failure rates, the runtime checks available credits after existing reservations, applies the budget policy, and either proceeds, offers a smaller scope or cheaper tier, asks for a top-up, or requests approval. Credits are reserved at the policy percentile, and a batch pauses if actual spend runs ahead of the forecast beyond a tolerance.

### 23.4 Tasks

**EP-0409 (Phase 4) — Cost event model and price versions.** Extends EP-0405: estimated versus actual amounts, retry index, outcome, attribution method, currency and exchange-rate date, and price versions. Acceptance: no billable or costly operation exists without a cost record; the record links to the credit ledger.

**EP-0410 (Phase 4) — Cost Estimator.** Estimator service producing low, expected and high estimates with confidence, using historical retry and failure rates. Acceptance: estimate error is recorded per provider, model and content type from the first run.

**EP-0910 (Phase 9) — Budget policies and pre-run approval.** Guards per task, workflow, campaign, day, tenant, provider and platform, each warn, require approval or block, with plan defaults and named approver roles; reservation at the policy percentile; mid-run re-forecast. Acceptance: a seeded batch of 100 videos with insufficient credits stops before any provider call; a batch that overruns its forecast pauses and asks.

**EP-0911 (Phase 9) — Failure classification and absorption policy.** Classify failures (provider, platform, quality rejection, customer-requested, invalid input) and apply the approved policy matrix to credits and cost attribution. Acceptance: reserved credits are released correctly for each class, and cost of failure is reported per provider, model and content type.

**EP-0912 (Phase 9) — Allocation keys and profitability.** Documented allocation keys for shared infrastructure and storage; margin snapshots by customer, plan and usage type; margin-floor alerts. Acceptance: profitability reconciles to the ledger and to provider invoices within a stated tolerance, and unmatched items are flagged.

**EP-0913 (Phase 9) — Loss-prevention controls.** Trial and free-credit abuse signals, chargeback and refund monitoring, storage quotas and lifecycle rules, retry-storm and runaway-agent stops, enterprise price guardrails, and a CI check that fails the build for any costed operation without a meter. Acceptance: each control fires in a seeded test.

**EP-1117 (Phase 11) — Financial Intelligence Center UI.** Overview, cost explorer, customer profitability, plan and usage-type profitability, failure and retry cost, credit economics, forecasts and budgets with pending approvals, alerts, reconciliation, and a pricing lab labeled as hypotheses. Every metric shows definition, source and freshness; access is limited to the Owner and Platform Finance. Acceptance: no tenant can see platform costs or margins, and agency margins are never visible to the agency's clients.

### 23.5 Decisions needed from the owner

Failure-cost policy matrix; reservation percentile; expensive-task thresholds and re-forecast tolerance; margin floor per plan; trial caps and payment at sign-up; credit price, included credits and expiry; currency and exchange-rate source; and who approves overruns.

## 24. Visual Asset and Reference Manager

This section implements blueprint Part 36. It **extends** the existing Asset Library (EP-0307), Brand Brain, the character bible (blueprint 29.6) and the adapter contract. It must not become a parallel system. Phase 0 verifies against the repository what already exists; nothing below is marked implemented.

### 24.1 Existing versus new (blueprint level)

| Capability | Status |
| --- | --- |
| Asset Library with versions, rights, provenance, tenant isolation; upload validation; malware-scan hook | Already designed (EP-0307) |
| Character bible and continuity checks; brand and product references | Partially designed (29.6, Brand Brain) |
| Asset type catalogue; multi-file and mobile upload; AI analysis with review; scene reference roles, priority and conflict rules | Newly specified |
| Character profiles with versions and retrieval; provider reference passing; scene-to-asset traceability; rights confirmation and moderation; retention verification | Partially designed, extended |

### 24.2 Rules that shape every task

- One asset store, one library, one permission model. Extend existing entities; add new ones only where nothing equivalent exists.
- AI analysis stores `customer_provided`, `ai_suggested` and `customer_verified` separately and **never silently overwrites customer data**.
- Reference priority is deterministic and recorded: required scene-specific, required character (with outfit), required environment and object, series style, then optional references. **Required references are never dropped silently**; if a provider cannot accept them, the router picks another provider or the scene is blocked for the customer to decide.
- Private assets have no public URLs; signed URLs are short-lived. Uploading an image does not grant EPISODE commercial usage rights.
- Every generated scene links to the exact asset versions, profile versions and reference resolution record used.

### 24.3 Tasks

**EP-0317 (Phase 3) — Asset type registry and library extension.** Asset types as registry data (character, outfit, location, object, style, scene-specific, background, brand and product), metadata, relationships, usage history, search and filters, thumbnails, stable IDs; extend existing tables where present. Acceptance: adding a new type needs only a registry row, validators and a UI form definition; versions keep one stable asset ID.

**EP-0318 (Phase 3) — Upload experience.** Multi-file upload from desktop and mobile with per-file progress, validation and errors, drag and drop, retry, preview, naming and categorization, duplicate warning by content hash, replace creating a new version, and archive instead of delete for assets used by approved episodes. Acceptance: a failed file can be retried alone; invalid, corrupted and oversized files are rejected with clear messages.

**EP-0319 (Phase 3) — Image analysis with review.** Optional vision analysis through the provider adapters, with confidence and model version, a review screen to accept, edit or reject suggestions, and cost recording. Acceptance: a test proves analysis never overwrites customer-provided metadata; the provider's data-use terms are verified first.

**EP-0320 (Phase 6) — Character profiles and reference management.** Persistent profiles (ID, name, references, appearance, outfits, related assets, series, version history) extending the character bible; retrieval for later scenes; adapter-specific reference passing by documented capability. Acceptance: a scene records the profile version it used; no provider is assumed to behave like another.

**EP-0321 (Phase 6) — Scene reference integration and Reference Resolution Service.** Scene editor reference panel, reference roles, priority and conflict rules, per-scene reordering, dropping optional references with customer notice, and a `reference_resolution` record per generation. Acceptance: priority and conflict tests pass; a required reference that cannot be satisfied blocks the scene.

**EP-0322 (Phase 3 and 12) — Rights, moderation, storage and retention.** Rights confirmation records, moderation at upload and before generation, private storage and signed URLs, metadata stripping option, lifecycle and retention rules, quotas, deletion verification and restore tests that include assets. Acceptance: signed URLs expire; deleting an asset is verified across stores; moderation rejection is tested.

## 25. Intelligent Production Router

This section implements blueprint Part 37. It extends the adapter contract, model registry and job lifecycle (EP-0401 to EP-0403), the Cost Estimator and budget policies (EP-0410, EP-0910), the quality rubric (29.7) and the change watch (EP-1210). **Providers are interchangeable engines; EPISODE owns the workflow, asset management, orchestration, routing, quality control, customer experience and billing logic.**

### 25.1 Existing versus new (blueprint level)

| Capability | Status |
| --- | --- |
| Adapter contract, job lifecycle, unknown-outcome rule; cost estimator and budget guards; quality rubric and benchmarks; change watch | Already designed |
| Model registry and routing by task type, quality, latency, price | Partially designed (EP-0402) |
| Scene classification; two-stage routing with explanations; owner-only routing controls; customer transparency | Newly specified |
| Capability registry provenance, consistency evaluation, fallback that preserves mandatory requirements, per-task-type benchmarks, limits per series, episode and job | Partially designed, extended |

### 25.2 Rules that shape every task

- **Hard filter first:** remove providers that cannot meet mandatory capabilities, are unavailable, disabled or out of region, break content policy, or cannot be afforded within credits and budgets. **Then** a configurable weighted score. Never cheapest-only; never an ineligible provider.
- Mandatory requirements match only capabilities marked `documented` or `benchmarked`, with source and verification date.
- Fallback must satisfy the scene's mandatory requirements and never silently degrades important visual requirements. After a timeout the outcome is unknown: reconcile first.
- Retries, regenerations and fallback chains have hard caps; every attempt, reason and extra cost is recorded.
- The production cost ledger is not a new table: it is a view over cost events and the immutable credit ledger.
- Admin controls belong only to the owner and authorized staff; customers never see credentials, global pricing or routing controls.
- Mocks are labeled test doubles, never presented as production integrations.

### 25.3 Tasks

**EP-0411 (Phase 4) — Scene classifier.** Produce a `scene_profile` (scene type, animation style, characters, dialogue and lip-sync, camera movement, action and environment complexity, references, required quality, duration) and derive mandatory and preferred capabilities; human override. Acceptance: classification is stored with the scene and appears in the routing record.

**EP-0412 (Phase 4) — Capability registry and Provider Integration Matrix.** Registry records with provenance per capability, versioned prices, limits, availability and latency; verify every candidate provider (Veo, Runway, Kling, HeyGen, image and voice providers) from current official sources and record the 13 verification items in `docs/integrations/`. Acceptance: changing a capability or price needs no orchestration code change; only accessible integrations are implemented.

**EP-0413 (Phase 4 and 6) — Routing engine.** Hard filter, weighted score with weights per plan, task type and bounded customer override, ordered fallback chain, and an explanation record for every decision. Acceptance: tests prove ineligible providers are never chosen, cheapest-only never occurs, and identical inputs and policy version give identical decisions.

**EP-0414 (Phase 4 and 6) — Fallback, retry and idempotency.** Triggers (unavailable, failed, timeout, rate limit, missing capability), mandatory-requirement verification of the fallback, per-task-type retry policy, idempotency keys, and caps. Acceptance: fallback records original provider, fallback provider, reason, retry count, extra cost and result; no duplicate charge occurs in a double-submit test.

**EP-0415 (Phase 9) — Spending limits per customer, series, episode and job.** Extend EP-0910 with the extra levels and their warn, approve or block modes. Acceptance: a series or episode limit stops dispatch before any provider call.

**EP-0613 (Phase 6) — Character consistency evaluation.** Compare outputs with the profile and recent accepted scenes using vision-model evaluation and similarity signals; scores with confidence; human review queue for uncertain cases; history per profile version. Acceptance: borderline cases reach a human; the UI never claims perfect consistency.

**EP-0614 (Phase 6) — Post-generation quality evaluation.** Extend the rubric with reference adherence and lip-sync, configurable thresholds, a regeneration mark, an alternative provider suggestion, manual approval and a capped regeneration count. Acceptance: no unbounded regeneration; the reason is recorded.

**EP-0615 (Phase 6) — Production transparency for customers.** Scene status, progress, reliable ETA only, credit consumption, failed-scene notices and regeneration options without internal technical detail. Acceptance: no provider credentials, internal costs or routing weights are exposed; whether provider names are shown follows the owner's decision.

**EP-0616 (Phase 6) — End-to-end production scenario test.** The 14-step scenario (new series, character and location uploads, analysis, episode, scene references, classification, routing, generation, quality evaluation, fallback, assembly, cost and credit recording, delivery) with failure injection. Acceptance: the scenario passes in CI against sandbox or verified providers.

**EP-1118 (Phase 11) — Router admin controls and benchmarks.** Command Center pages to enable or disable providers and models, edit routing priorities, quality thresholds, cost weights and fallback rules, watch provider health, review benchmarks by task type and language, generation costs, customer production limits, failed jobs and storage usage; every change audited, versioned and reversible; the two-person rule for material changes; an offline what-if simulation on historical jobs. Acceptance: customers cannot reach these routes; a routing change is simulated before activation.

### 25.4 Decisions needed from the owner

Whether customers see provider names; initial provider shortlist after verification; default routing weights per plan; quality thresholds per task type; reference limits per plan; and the minimum benchmark sample size before metrics influence routing.

## 26. Pre-development audit gate (Gate G0)

This section implements blueprint Part 38 and the prompt `EPISODE_PreDevelopment_Audit_Prompt.md`. **No development begins until the audit is complete, no P0 gap remains and the owner approves.**

### 26.1 Working order

1. Update the plan: blueprint, this guide, the HTML specification and the prompts.
2. Run the independent audit (Phases 1 to 11 of the audit prompt, including the Plan Red Team review).
3. Correct every P0 and P1 gap in the documents.
4. Run the audit again and verify closures against evidence.
5. The owner approves in writing. Only then does Phase 1 begin.

### 26.2 Statuses and priorities

Requirement status: COMPLETE, PARTIAL, MISSING, CONFLICT, UNVERIFIED. A requirement is not COMPLETE merely because a document mentions it; it needs implementation requirements and acceptance criteria. Gap priority: P0 critical (before development begins), P1 high (before the relevant module), P2 medium, P3 future. Readiness is scored 0 to 100 per domain with evidence, with an overall decision of NOT READY, CONDITIONALLY READY or READY FOR DEVELOPMENT. **No READY decision while any P0 gap remains, and a high score never overrides a critical issue.**

### 26.3 Tasks (Phase 0)

**EP-0011 — Run the pre-development audit.** Produce the nine documents in `docs/audit/`: PRE\_DEVELOPMENT\_AUDIT, REQUIREMENTS\_TRACEABILITY\_MATRIX, ARCHITECTURE\_GAP\_ANALYSIS, CROSS\_DOCUMENT\_CONSISTENCY\_REPORT, PROVIDER\_TECHNICAL\_VALIDATION, SECURITY\_AND\_OPERATIONAL\_READINESS, TESTING\_COVERAGE\_AUDIT, PRE\_DEVELOPMENT\_ACTION\_PLAN and RED\_TEAM\_PLAN\_REVIEW, plus an executive summary in the main documentation. Acceptance: every requirement has a traceability status; every external dependency separates confirmed from assumed capabilities; gaps carry ID, risk, recommendation, documentation change and acceptance criteria.

**EP-0012 — Plan Red Team review (Gate 1).** The Red Team attacks the plan and proposes plan amendments (blueprint 39.4). Acceptance: each finding has severity, affected section, evidence, proposed amendment and test; no critical or high plan finding stays open without an owner-approved exception with expiry.

**EP-0013 — Correct gaps and re-audit.** Apply P0 and P1 corrections through pull requests, rerun the audit and the Plan Red Team on the amended text, and record the readiness decision. Acceptance: zero open P0 gaps; the owner's written approval is stored as an ADR. This closes Gate G0.

## 27. Red Team: plan and code

This section implements blueprint Part 39. The Red Team is an agent team with its own **Team Leader** and specialists, with two gates: it attacks the **plan** before development and the **code** after implementation, and it proposes fixes to the people and agents who own them.

### 27.1 How it differs from Security and QA

The Security Team defends and approves release security. Independent QA tests that the running system behaves as specified. The Red Team asks how an attacker or abuser would defeat the plan or the code and what the fix is. None overrides another; Red Team findings use the same lifecycle, and a critical finding blocks exit like any critical security finding.

### 27.2 Team

| Agent | Purpose | Gate |
| --- | --- | --- |
| Red Team Team Leader | Scopes engagements, deduplicates and ranks findings, sets severity, decides retests, reports to the Orchestrator and the owner; cannot change plan or code | 1 and 2 |
| Threat Modeling | Attack surfaces, trust boundaries, abuse cases per Part and module | 1 |
| Plan Gap Analysis | Missing requirements, failure scenarios, security, data and money inconsistencies | 1 |
| Business Logic and Abuse | Billing, credits, trials, refunds, estimate and budget bypass, routing manipulation | 1 and 2 |
| Tenant and Access Attack | Isolation, IDOR, role escalation, grant and support-session abuse | 1 and 2 |
| AI and Agent Abuse | Prompt injection, tool misuse, memory poisoning, cross-agent escalation, mail and Guide Assistant abuse | 1 and 2 |
| Upload, Storage and Provider Attack | Upload attacks, signed URL misuse, asset exfiltration, spoofed webhooks, unsafe provider responses | 1 and 2 |
| Infrastructure and Supply Chain Attack | IAM, secrets, CI/CD, dependencies, containers, environment separation | 1 and 2 |
| Code Security Review | Vulnerabilities in changed and affected code, with reproducible failing tests | 2 |
| Remediation Advisor | Plan amendments at Gate 1; typed change requests to the code-writing agent at Gate 2 | 1 and 2 |

### 27.3 The two gates

**Gate 1, plan:** during the Pre-Development Audit, before each phase begins, and before a new Part or module is implemented (for example Parts 36 and 37). Findings with proposed plan amendments go to the plan owners, amendments are applied through a pull request and re-reviewed. Exit: no open critical or high plan finding.

**Gate 2, code:** after each task and phase, on every release candidate, and before production. Findings with minimal reproducible evidence and a fix proposal go as a typed change request to the Platform Engineering agent that wrote the code; it fixes on the task branch with a regression test; CI runs; the Red Team retests; independent QA confirms high and critical findings. Exit: no open critical or high code finding.

### 27.4 Rules of engagement and independence

Only EPISODE's own non-production environments and repositories, with synthetic data; never production, third-party systems or real people; no destructive tests outside sandboxes; resource, time and cost caps; evidence is a minimal reproducible test, never reusable exploit tooling; secrets found are rotated, never copied; every action logged. Red Team agents have read-only access to plan and code and can write only to the findings tracker and engagement reports. They cannot approve fixes to their own findings, and the code-writing agents cannot edit or close them.

### 27.5 Loop control

Each finding set has a maximum number of fix rounds (default three) and a time and cost budget. When it is exhausted, the finding escalates to the owner to accept risk with expiry, redesign or defer. There is no unbounded agent-to-agent loop.

### 27.6 Tasks

**EP-0112 (Phase 1) — Red Team rules of engagement and findings workflow.** Write the rules of engagement, the findings tracker fields (ID, gate, target, category, description, evidence, impact, likelihood, severity, proposed fix, required tests, owner, status, retest results, exception), severity definitions and loop limits. Acceptance: development agents cannot edit or close findings; exceptions require an approver and an expiry.

**EP-0113 (Phase 1) — Gate wiring in CI and pull requests.** A Red Team gate result field in the pull-request template and a phase-exit check that blocks on open critical or high findings. Acceptance: a seeded open critical finding blocks the phase-exit check.

**EP-0516 (Phase 5) — Red Team agent team.** Register the Team Leader and specialists with manifests, read-only credentials, evaluation suites and cost budgets; typed change requests to the authoring agent. Acceptance: a seeded vulnerability in a plan and one in code are each found, routed, fixed and retested in a rehearsal; Red Team agents cannot modify code, the plan or the status of their own findings.

**EP-1218 (Phase 12) — Code Red Team before production.** Final Gate 2 run on the release candidate, with the external penetration test scheduled (EP-1214). Acceptance: no open critical or high finding without an owner-approved exception; evidence links stored with the release.

The **Red Team Center** in the Command Center (open findings by severity and gate, rounds used, time to close, coverage, pending exceptions) is added to EP-1209.

### 27.7 Honest limits and decisions

A pass means no findings within the stated scope, not that the system is secure. The external human penetration test remains required. Decisions needed from the owner: fix-round limit, response targets by severity, who may grant exceptions, and the Red Team's cost budget per engagement.
