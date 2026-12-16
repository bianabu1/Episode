# EPISODE — Phase-by-Phase Build Guide for Claude Code

*Companion to `blueprint.md` (v1.1 + Parts 25–28), the End-to-End Specification (HTML) and the Master Activation Prompt. Target-state document: every claim about repository state must be verified in Phase 0.*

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
