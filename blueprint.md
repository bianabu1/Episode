# EPISODE

# Claude Code Master Integration & Execution Blueprint

**Master Product Specification · System Architecture · Development
Governance · AI Agent Organization · Security · QA · Infrastructure ·
Deployment**

-   **Version:** 1.3
-   **Status:** Master Project Blueprint
-   **Primary Development Environment:** Claude Code + VS Code
-   **Primary Cloud:** Google Cloud Platform (GCP)
-   **Source Control:** GitHub
-   **Primary Database:** PostgreSQL

------------------------------------------------------------------------

# PART 1 --- PROJECT VISION

## 1.1 What is EPISODE?

EPISODE is a **Multi-Agent AI Creative & Marketing Operating System**.
It transforms a simple marketing brief into a complete creative and
marketing operation. A customer provides a business description,
marketing objective, product, service, or campaign brief. EPISODE
coordinates specialized AI agents to:

1.  Research the business and market.
2.  Understand the brand and audience.
3.  Develop marketing strategies and campaign concepts.
4.  Develop series, episodes, characters, scripts, and storyboards.
5.  Generate images, videos, voices, and other authorized creative
    assets.
6.  Edit, render, localize, and adapt content for platforms.
7.  Prepare and publish approved campaigns through supported
    integrations.
8.  Monitor performance, analyze results, and recommend improvements.
9.  Track customer, operational, and financial intelligence.

**Core principle: One brief. An entire creative operation.**

EPISODE is a real B2B SaaS platform, not a collection of AI buttons or a
chatbot.

## 1.2 Product objectives

-   End-to-end marketing production and multi-agent coordination.
-   Multiple organizations, studios, and independent AI departments.
-   Brand-aware content generation and professional creative production.
-   Publishing, marketing integrations, analytics, and optimization.
-   Customer and financial intelligence.
-   Subscription and credit-based monetization.
-   Operational transparency, enterprise-grade security, web and mobile
    compatibility.

## 1.3 Product principles

1.  Every feature has a defined business purpose.
2.  Every operation has a traceable execution record.
3.  Every organization has isolated data.
4.  Every Agent has a defined identity, role, and permission set.
5.  Every AI generation records provider usage and cost.
6.  Critical operations have error handling and recovery.
7.  Critical workflows have automated tests.
8.  Production releases pass quality and security gates.
9.  Metrics, activity, progress, and test results must never be
    fabricated.
10. A UI-only or placeholder implementation is not a completed feature.

------------------------------------------------------------------------

# PART 2 --- PRODUCT STRUCTURE

The platform must include these modules:

1.  **Executive Overview:** organization overview, campaigns, production
    status, approvals, activity, AI usage, credits, finances,
    performance, notifications.
2.  **Brand Brain:** company and brand description, positioning,
    audience, voice, tone, visual identity, logos, colors, typography,
    products, guidelines, competitors, approved/prohibited messaging,
    knowledge documents.
3.  **Campaign Management:** objectives, strategy, audiences, platforms,
    budgets, duration, content requirements, approvals, status,
    performance.
4.  **Series & Episodes:** series and episode planning, story,
    characters, scripts, storyboards, visual references, continuity,
    version history.
5.  **AI Creative Studio:** text, image, video, voice, avatar,
    licensed/supported audio, editing, rendering, variations,
    localization, aspect ratios, previews.
6.  **Asset Library:** images, video, audio, scripts, storyboards, brand
    assets, uploads, generated assets, versions, metadata, search,
    permissions, retention and deletion.
7.  **Workflow Engine:** workflow builder and templates, dependencies,
    approvals, automation, retries, failure handling, execution history.
8.  **Content Calendar:** scheduled content, campaign timelines,
    publishing and approval status, platform schedules.
9.  **Publishing Center:** connected social/ad accounts, publishing,
    scheduling where supported, status, errors, permissions,
    limitations.
10. **Analytics Center:** views, impressions, engagement, clicks, CTR,
    leads, conversions, CPA, ROAS, platform comparisons, history, AI
    insights.
11. **Team & Approvals:** members, roles, studio assignments, tasks,
    queues, comments, history, notifications.
12. **Billing & Credits:** plans, packages, balance, immutable ledger,
    usage, invoices, payments, subscription changes, refunds, failures.
13. **Customer Intelligence:** profiles, organization and business
    categories, brand, usage, adoption, health, feedback, segments,
    churn and revenue insights.
14. **Financial Intelligence:** subscription/credit revenue, provider
    and GCP costs, payment fees, customer/generation profitability,
    margins, credit economics, budgets, alerts, pricing.
15. **Settings:** organization/studio, users, permissions, integrations,
    notifications, security, privacy, billing, regional preferences (time
    zone, formats) and content-language defaults. The application
    interface language is fixed (see Part 25.9).

------------------------------------------------------------------------

# PART 3 --- MULTI-TENANT ORGANIZATION STRUCTURE

## 3.1 Organization hierarchy

**Platform Super Admin → Organization → Studios → Teams → Users**

Each organization has independent users and memberships, studios, brand
information, campaigns, assets, workflows, connected accounts, AI usage,
billing, permissions, and audit history.

## 3.2 User roles

Platform-level: Platform Super Admin, Platform Administrator, Platform
Support.

Organization-level: Organization Owner, Organization Admin, Creative
Manager, Marketing Manager, Team Leader, Team Member, Finance Manager,
Client Viewer.

Permissions must be granular and enforced server-side.

## 3.3 Tenant isolation

Enforce isolation in API authorization, database access, storage paths
and policies, cache keys, background jobs, agent context, event
messages, analytics, connected accounts, and logs containing customer
data. Never trust a client-supplied tenant identifier without verifying
membership and authorization.

------------------------------------------------------------------------

# PART 4 --- COMPLETE SYSTEM ARCHITECTURE

## 4.1 Architectural layers

1.  **Client Applications:** Next.js web app, admin portal, mobile app,
    responsive UI, fixed-language interface with multilingual content
    handling (see Part 25.9 and Part 29.5), accessibility.
2.  **API and Backend:** API gateway, authentication, authorization,
    organization management, business logic, validation, versioning,
    rate limits.
3.  **Organization & Identity:** tenants, studios, users, roles,
    permissions, sessions, invitations, identity providers.
4.  **Creative Engine:** campaign, series, episode, script, storyboard,
    character, asset and versioning engines.
5.  **AI Engine:** provider adapters, model routing, prompt/context
    management, orchestration, usage tracking, output validation, cost
    calculation.
6.  **Workflow Engine:** definitions, scheduling, dependencies,
    background jobs, events, retries, approvals.
7.  **Publishing Engine:** social/ad integrations, OAuth, publishing,
    scheduling, platform responses and history.
8.  **Intelligence Engine:** campaign, customer, financial and creative
    analytics, recommendations and reporting.
9.  **Billing Engine:** subscriptions, payments, credits, invoices,
    entitlements, refunds, reconciliation.
10. **Asset Engine:** uploads, media processing, object storage,
    rendering, metadata, access and retention.
11. **Infrastructure:** Cloud Run, Cloud SQL, Cloud Storage, Pub/Sub,
    Cloud Tasks, Memorystore, Secret Manager, Cloud KMS, Artifact
    Registry, Logging and Monitoring.
12. **Security & Operations:** IAM, encryption, security testing,
    monitoring, disaster recovery, audit and incident response.

## 4.2 Architectural approach

Start with a modular monolith for the main backend and independently
deployed background workers. Do not create many microservices without
measurable need. Keep clear module boundaries and stable contracts to
allow future extraction. Use event-driven architecture for asynchronous
workflows, PostgreSQL for transactional data, object storage for media,
and queues for long-running AI/production operations.

------------------------------------------------------------------------

# PART 5 --- AI AGENT ORGANIZATION

Agents are specialized workers with defined responsibilities,
permissions, tools, context, and measurable outputs---not merely buttons
that call a model.

## 5.1 Level 1 --- Chief Orchestrator Agent

Understands objectives; creates plans and tasks; assigns departments;
tracks dependencies; coordinates Team Leaders; resolves conflicts;
monitors progress; escalates risks; requests human approvals; verifies
completion evidence. It must not have unrestricted permissions.

## 5.2 Level 2 --- Department Team Leaders

Create these Team Leaders:

1.  Creative Team Leader.
2.  Production Team Leader.
3.  Marketing Team Leader.
4.  Customer Intelligence Team Leader.
5.  Financial Intelligence Team Leader.
6.  Platform Engineering Team Leader.
7.  Independent QA Team Leader.
8.  Security Team Leader.
9.  Architecture Review Team Leader.
10. Infrastructure Team Leader.
11. Publishing Team Leader.
12. Data & Analytics Team Leader.

Each Team Leader understands department objectives, receives work from
the Orchestrator, assigns specialist agents, reviews outputs, tracks
dependencies, identifies risks, evaluates quality and integration
compatibility, escalates blockers, records decisions, and requests
corrections.

**Added in v1.3 (Part 39):** 13. **Red Team Team Leader**, with
specialists for threat modeling, plan gap analysis, business-logic
abuse, tenant and access attack, AI and agent abuse, upload, storage and
provider attack, infrastructure and supply-chain attack, code security
review and remediation advice. The Red Team attacks the plan before
development (Gate 1) and the code after implementation (Gate 2), and
proposes fixes to the plan owners and to the agent that wrote the code.
Platform Operations and Assurance (Parts 26.5 and 31) are additional
teams added in v1.2.

## 5.3 Level 3 --- Specialist Agents

**Creative:** Market Research, Brand Strategy, Campaign Strategy,
Creative Concept, Series Development, Episode Development,
Scriptwriting, Storyboard, Character Design, Creative Copy.

**Production:** Image Generation, Video Generation, Voice, Avatar,
Audio, Editing, Rendering, Localization, Media Quality.

**Marketing:** Audience Research, Platform Strategy, Advertising
Strategy, Campaign Configuration, Publishing, Performance Analysis,
Optimization Recommendation.

**Engineering:** Backend, Frontend, Database, API Integration, Mobile,
Infrastructure, DevOps, Documentation.

**Financial:** Cost Intelligence, Billing, Credit Management,
Profitability, Budget Control, Pricing Intelligence.

**Customer Intelligence:** Customer Profile, Usage Intelligence,
Customer Health, Customer Feedback, Churn Intelligence, Product
Opportunity.

**Independent QA:** Requirements Analysis, Test Design, API Testing,
Integration Testing, Regression Testing, Security Testing, Performance
Testing.

**Security:** Application Security, Identity Security, AI Security, Data
Security, Infrastructure Security, Vulnerability Assessment, Incident
Analysis.

The platform must keep two operational agent groups distinct: -
**Platform Agents:** build, maintain, test, secure, and operate EPISODE
itself. - **Customer Operations Agents:** perform creative, production,
marketing, publishing, analytics, and customer-facing work for EPISODE
customers.

Do not confuse platform-development agents with customer-facing
creative/marketing agents. Department membership, tenant context,
permissions, budgets, and audit trails must remain appropriately
separated.

## 5.4 Agent execution contract

Every Agent has Agent ID, role, department, version, allowed tools,
permission scope, input/output contracts, context requirements, task
limits, timeouts, retry policies, cost limits, audit events, and
escalation rules. Do not rely on one enormous system prompt; provide
task-specific context through a controlled context service.

## 5.5 Agent memory and context

Maintain System, Architecture, Department, Task, Historical, Risk,
Decision, and Customer Context categories. Every memory item has an
owner, source, timestamp, classification, and access policy. Never
expose one tenant's private information in another tenant's context.

## 5.6 Agent autonomy levels

-   **Autonomous:** research, drafting, internal analysis, code changes
    in approved development branches, and authorized test execution.
-   **Approval required:** production deployment, publishing, material
    budget changes, sensitive exports, permission changes,
    payment/refund operations.
-   **Restricted:** production secrets, destructive production
    operations, critical financial operations, security policy changes.

Enforce permissions in the execution environment, not only in prompts.

------------------------------------------------------------------------

# PART 6 --- DEVELOPMENT, QA AND SECURITY GOVERNANCE

## 6.1 Development Team

Responsible for architecture implementation, frontend, backend,
database, integrations, infrastructure, mobile, documentation, bug
fixes, commits and PRs. Every task has a GitHub branch and traceable
task ID.

## 6.2 Independent QA Team

QA is independent from implementation. It receives requirements,
acceptance criteria, API contracts, approved schemas, public interfaces,
test environment and synthetic data. During independent black-box test
design, QA must not access source code, developer branches,
implementation notes, or developer test results.

QA designs tests before implementation completes where practical, then
tests the actual running application/API. It produces test plans, cases,
expected/actual results, failure evidence, reproduction steps and
regression results. Cover negative/boundary cases, permissions, tenant
isolation, integration failures, retries and concurrency. A separate
Code Review Agent may inspect source; it does not replace independent
QA.

Enforce QA separation technically with separate credentials,
repositories/permissions, and environments. A prompt instruction alone
is insufficient.

## 6.3 Security Team

Security operates independently from Development. Responsibilities:
security architecture, threat modeling, identity/permissions, dependency
and secret scanning, API and AI security, tenant isolation,
infrastructure security, findings and release security approval.
Critical findings block release unless an authorized, documented
exception is approved.

## 6.4 Architecture Review

Evaluate compatibility, module boundaries, data integrity, scalability,
performance, reliability, security, maintainability, operating cost,
dependencies and technical debt. Record important decisions as ADRs.

## 6.5 Deterministic quality gates

AI review is not sufficient. Use unit/integration/E2E tests, static
analysis, type checking, dependency and secret scans, infrastructure
policy checks, migration validation, build verification and deployment
verification.

------------------------------------------------------------------------

# PART 7 --- GITHUB INTEGRATION

GitHub is the source of truth for code, branches, commits, PRs, reviews
and release history. The EPISODE Command Center is the operational
source of truth for task execution, agent activity, dependencies and
evidence-based progress. Link both using stable IDs and synchronized
events/webhooks.

## 7.1 Repository strategy

Recommended structure (adapt to the selected stack; do not force
unnecessary packages):

``` text
episode/
  apps/                  # web, mobile, api, admin, workers
  packages/              # database, auth, permissions, organizations,
                         # studios, brand, campaigns, creative, AI,
                         # media, workflows, publishing, analytics, billing
  infrastructure/        # terraform, docker, gcp, environments
  database/              # migrations, seeds, schemas
  tests/                 # unit, integration, e2e, security, performance
  docs/                  # architecture, API, database, integrations,
                         # deployment, security, agents, operations
  .github/workflows/
  README.md
  IMPLEMENTATION_PLAN.md
  plan.json
  .env.example
  docker-compose.yml
```

## 7.2 Branching

Examples: `feature/EP-101-authentication`,
`feature/EP-102-credit-wallet`, `feature/EP-103-agent-orchestration`,
`bugfix/EP-104-webhook-idempotency`,
`infra/EP-105-cloud-run-deployment`. Use a task branch per task, not one
shared branch for all agents.

## 7.3 Pull Request lifecycle

1.  Orchestrator creates task and links it to GitHub.
2.  Developer creates branch and implements.
3.  Developer runs relevant checks, commits, pushes and opens PR when
    authorized.
4.  CI runs; independent QA performs relevant black-box tests.
5.  Code Review Agent and security checks review the change.
6.  Findings are resolved; required approvals are recorded.
7.  Authorized merge occurs; deployment and verification follow release
    policy.
8.  Evidence is recorded in the Command Center.

## 7.4 Branch protection

Protect main and production release branches. Require PRs, CI, reviews,
resolution of blocking findings, no unauthorized direct pushes or force
pushes, and authorized deployment approvals. Use narrowly scoped
credentials per automation identity.

------------------------------------------------------------------------

# PART 8 --- EPISODE AGENT COMMAND CENTER

The Command Center displays real activity, never simulated data.

## 8.1 Navigation

1.  Executive Overview; 2. Agent Directory; 3. Department Management; 4.
    Live Task Monitor; 5. Development Center; 6. Independent QA
    Center; 7. GitHub Integration; 8. Pull Request Monitor; 9. Code
    Review Center; 10. Test Results; 11. Agent Replay; 12. Dependency
    Graph; 13. Evidence-Based Progress; 14. Security & Risk Center; 15.
    Architecture Decisions; 16. Bugs & Incidents; 17. Infrastructure
    Health; 18. AI Usage & Costs; 19. Release Management; 20. Activity &
    Audit Logs.

## 8.2 Agent Replay

Chronological events: agent start, task receipt, context load, tool
call, decision, output, error, retry, commit, PR, test, approval and
completion. Redact secrets and sensitive customer information.

## 8.3 Dependency Graph

Show relationships among agents, tasks, modules, APIs, databases,
providers, tests, PRs and releases. Detect blocked tasks, circular
dependencies, critical paths, shared-component conflicts and unresolved
upstream dependencies.

## 8.4 Evidence-Based Progress

Derive progress from verifiable evidence: approved requirements, test
plans, commits, PRs, passed builds/tests/scans, reviews, merge and
verified deployment. Show estimated progress separately from verified
completion. Never treat an Agent's self-reported percentage as proof.

## 8.5 Metrics

Active agents; running/completed/blocked/failed tasks; open PRs; pending
reviews; failed CI; passed/failed tests; security findings; release
readiness; agent costs. Values must come from persisted records or
identified external sources.

------------------------------------------------------------------------

# PART 9 --- SECURITY & COMPLIANCE GOVERNANCE

Security is a core architectural requirement, not a final phase.

## 9.1 Security architecture

Authentication, authorization, RBAC, least privilege, session
management, secure token expiry/refresh, 2FA where appropriate, secrets
management and rotation, HTTPS/TLS, encryption at rest/in transit, audit
logs, rate limiting, brute-force protection, secure password reset,
security headers, CSP and secure cookie flags.

## 9.2 Application security

Protect against SQL injection, XSS, CSRF, SSRF, IDOR, mass assignment,
path traversal, command injection, clickjacking, open redirects, unsafe
uploads and dependency vulnerabilities. Validate input server-side; use
parameterized queries and secure framework defaults.

## 9.3 AI and Agent security

Agent identity/permissions, tool access control, prompt-injection
protection, untrusted-input isolation, output validation, human approval
gates, audit trail, budget limits, tenant-aware context, tool
restrictions and restricted production access. Generated text is never
authorization. Validate sensitive actions against deterministic policy
rules.

## 9.4 Integration security

OAuth scope restrictions, secure token storage, webhook signature
verification and idempotency, token refresh/revocation, and connection
health monitoring.

## 9.5 Data security and privacy

Tenant isolation, classification, encryption, retention/deletion,
backup/recovery, access auditing, export controls, consent and
permissions.

## 9.6 Security testing

Dependency and secret scans, static analysis, API security,
authorization, tenant-isolation and upload tests, qualified penetration
testing, and infrastructure review.

------------------------------------------------------------------------

# PART 10 --- GOOGLE CLOUD PLATFORM

GCP is the primary infrastructure provider. Use separate projects or
equivalent strong boundaries for Development, Staging, Production, and
shared platform services where needed.

  GCP service                  Responsibility
  ---------------------------- -------------------------------------------
  Cloud Run                    APIs, workers, web apps and Agent workers
  Cloud SQL PostgreSQL         Primary transactional database
  Cloud Storage                Media and asset storage
  Pub/Sub                      Event-driven communication
  Cloud Tasks                  Controlled task execution
  Memorystore                  Redis caching and coordination
  Secret Manager               Secrets and credentials
  Cloud KMS                    Key management
  Cloud Scheduler              Scheduled operations
  Cloud Logging / Monitoring   Logs and monitoring
  Artifact Registry            Container images
  Cloud CDN                    Content delivery
  Cloud Armor                  Edge protection where appropriate

## 10.1 Infrastructure as Code

Use Terraform. Review, version, validate and apply changes to the
correct environment; do not expose secrets; maintain rollback/recovery
procedures.

## 10.2 Agent Runtime

Build a persistent GCP Agent Runtime with orchestrator service, agent
workers, queues, context service, tool registry, permission enforcement,
execution records, cost tracking, retries, cancellation, timeouts and
human approvals. Claude Code is a development tool; the deployed Agent
Runtime operates EPISODE agents.

------------------------------------------------------------------------

# PART 11 --- DATABASE AND DATA GOVERNANCE

PostgreSQL is the primary relational database.

## 11.1 Core data domains

-   **Organization:** organizations, studios, users, memberships, roles,
    permissions, invitations.
-   **Creative:** brands, brand_assets, campaigns, campaign_briefs,
    series, episodes, characters, scripts, storyboards, creative_assets,
    asset_versions.
-   **Agent system:** agents, agent_departments, agent_sessions,
    agent_tasks, task_dependencies, task_events, task_outputs,
    agent_decisions, agent_memory, agent_tool_permissions.
-   **Workflow:** workflows, workflow_versions, workflow_executions,
    workflow_steps, approvals, background_jobs.
-   **QA & Security:** test_plans, test_suites, test_cases,
    test_executions, test_evidence, test_failures, security_findings,
    risk_assessments, audit_logs.
-   **GitHub & Releases:** github_repositories, github_branches,
    github_commits, github_pull_requests, github_reviews,
    github_workflow_runs, github_check_results, deployment_records,
    release_gates.
-   **Billing & Finance:** subscriptions, subscription_events,
    credit_accounts, credit_ledger, payment_records, invoices,
    provider_costs, ai_usage_records, infrastructure_costs,
    customer_costs, customer_profitability.
-   **Marketing:** ad_accounts, ad_campaigns, ad_spend_records,
    ad_performance_metrics, publishing_accounts, publishing_jobs,
    publishing_results.
-   **Intelligence:** customer_profiles, customer_insights,
    customer_segments, customer_feedback, customer_health,
    financial_alerts, product_insights.
-   **Build/Test Orchestration:** build_runs, test_runs, test_workers,
    test_environments, port_leases, resource_leases, test_artifacts,
    environment_cleanup_events.

These are logical domains. Define actual schemas, indexes, constraints,
foreign keys, retention and migrations.

## 11.2 Database rules

Use migrations; explicit tenant ownership; appropriate foreign keys and
unique constraints; transactions for financial operations; idempotency
for external events; recovery planning for destructive migrations;
migration tests; backup/restore procedures. Port leases and worker
leases must have owner, scope, expiration/heartbeat, status and cleanup
records; do not treat a port number alone as a durable lock.

------------------------------------------------------------------------

# PART 12 --- AI PROVIDER INTEGRATIONS

Build a provider-agnostic layer; do not couple business logic to one
provider.

  Category    Candidate providers
  ----------- ---------------------------
  LLM         Anthropic Claude, OpenAI
  Image       OpenAI Images, FLUX
  Video       Google Veo, Runway, Kling
  Avatar      HeyGen
  Voice       ElevenLabs
  Rendering   FFmpeg
  Storage     Google Cloud Storage

These are candidates, not guaranteed capabilities. Before
implementation, verify official API documentation, authentication,
pricing, availability, rate limits, licensing and supported operations.

Each adapter exposes provider identity, capabilities, request
validation, submission, job status, result retrieval, error mapping,
retries, usage reporting, cost calculation and cancellation where
supported.

Route by task type, quality, latency, availability, price, user
preferences and provider restrictions. Record actual provider/model for
every generation.

------------------------------------------------------------------------

# PART 13 --- FINANCIAL INTELLIGENCE & BILLING

## 13.1 Business model

Subscription plans, included subscription credits, additional purchased
credits, usage limits and optional enterprise agreements.

## 13.2 Payment architecture

Candidate arrangement: Paddle for eligible web subscriptions, Apple
StoreKit for applicable iOS digital purchases, Google Play Billing for
applicable Android digital purchases. Verify current policies,
eligibility, tax and regional requirements; do not assume one method
works everywhere.

## 13.3 Credit ledger

Use an immutable ledger. Each operation records transaction ID, customer
and organization IDs, type, amount, currency where applicable, related
operation, timestamp, status and idempotency key. Separate subscription
and purchased credits.

## 13.4 AI cost tracking

Record provider, model, quantity/units, actual cost, currency, pricing
version, credits charged, retry cost, discounts/adjustments,
customer/org and generation task. Reserve and finalize asynchronous
jobs; prevent double deductions and negative balances transactionally.

## 13.5 Financial intelligence

Revenue, AI/infrastructure/payment costs, gross margin, customer and
plan profitability, credit economics, cost per generation/campaign, and
budget alerts. Customer ad spend is separate from EPISODE revenue and
operating costs.

------------------------------------------------------------------------

# PART 14 --- CUSTOMER INTELLIGENCE

## 14.1 Customer profile

Track relevant organization, business category, studios, users, brand,
products/services, marketing objectives, connected platforms, usage,
subscription, credit use, preferences and feedback.

## 14.2 Governance

Each insight includes source, confidence, observation time, expiry where
relevant, organization ownership, classification, visibility, consent or
other legal basis, evidence reference, and agent/model version. Separate
verified facts from AI inferences. Never expose private customer content
in aggregate intelligence or train on it without appropriate legal
basis, permissions and transparent disclosure.

------------------------------------------------------------------------

# PART 15 --- PUBLISHING AND ADVERTISING INTEGRATIONS

Candidate platforms: Meta, Instagram, Facebook, TikTok, YouTube and
Google Ads. Use official APIs and authorized OAuth permissions only.

Subject to verified API permissions: connect accounts, retrieve
authorized data, create supported content, prepare campaign
configurations, submit approved publishing requests, retrieve metrics,
monitor status and handle errors/tokens.

Separate EPISODE costs/revenue from customer ad budgets and platform
spend. Require human approval for material budget increases and
sensitive campaign changes. Never claim an action is supported until
verified against current official API documentation.

------------------------------------------------------------------------

# PART 16 --- OBSERVABILITY AND RELIABILITY

Implement structured logging, monitoring, alerting, error tracking,
distributed tracing, uptime monitoring, health checks, cost monitoring,
performance budgets, load testing, graceful shutdown, timeouts,
exponential backoff, circuit breakers, connection pooling, caching and
cache invalidation. Use correlation IDs. Never log passwords, API keys,
tokens, payment credentials or unnecessary personal information.

Plan for provider outages, database interruptions, queue failures,
duplicate webhooks, storage failures, network timeouts, partial
generation failures, worker termination and deployment failures. Retry
only when safe; use dead-letter handling and recovery procedures.

------------------------------------------------------------------------

# PART 17 --- TESTING STRATEGY AND PARALLEL EXECUTION

## 17.1 Testing levels

Unit, integration, API contract, end-to-end, black-box, security,
performance, regression, migration and disaster-recovery testing.

## 17.2 Critical scenarios

-   **Authentication:** invalid credentials, expired sessions,
    unauthorized access, token refresh, permissions.
-   **Tenant isolation:** cross-organization access, agent context
    access, cross-tenant cache/job access.
-   **Billing:** duplicate/out-of-order webhooks, failed payment,
    duplicate deduction, concurrent spending, failed generation
    reconciliation.
-   **AI:** provider timeout/failure, invalid output, retry cost, budget
    limit, unauthorized tools, prompt injection.
-   **Publishing:** missing approval, expired OAuth, API rejection,
    duplicate request, partial failure.
-   **Infrastructure:** worker shutdown, queue backlog, DB connection
    exhaustion, rollback, backup restoration.

## 17.3 Test evidence

Every execution stores test ID, environment, build/commit, test data
reference, timestamps, expected/actual result, status, logs/evidence,
and responsible suite. Agent self-report is not proof.

## 17.4 Parallel Build & Test Execution --- Frontend

The Frontend development and automation-test workflow must support
concurrent builds and test runs. A test worker must not wait for another
worker merely because both expect to use the same default local port.

Implement a **Port Allocation & Test Environment Manager** with these
requirements:

1.  Define configurable, non-overlapping port ranges for frontend
    development servers, preview servers, browser-test workers, mock
    services and other local dependencies. Store the ranges in one
    documented configuration; do not scatter hard-coded port numbers
    across tests.
2.  Allocate a unique port or port set to each concurrently running
    worker. Prefer OS-assigned ephemeral ports (`port: 0`) when the
    framework supports them safely. Otherwise allocate from a configured
    range.
3.  Allocation must be atomic and race-safe. A worker obtains a lease
    before starting a server and releases it in a `finally`/cleanup
    path. Leases include worker ID, task/run ID, process/container ID,
    port, host, creation time, heartbeat/expiry and status.
4.  Do not assume a port is free based only on a database record. Verify
    that the operating system can bind it. Handle bind failures by
    releasing/retrying with bounded attempts.
5.  Pass the assigned base URL/port to the test process through
    environment variables or explicit runtime configuration. Tests must
    not assume `localhost:3000` or another fixed default.
6.  Support isolated browser contexts and test data per worker. Avoid
    shared mutable state, fixed output directories, shared temporary
    filenames and conflicting test accounts.
7.  Start each worker's required frontend build/server independently
    when resource capacity permits. Reuse a verified build artifact only
    when the build inputs, commit, environment and configuration match;
    never share a mutable build directory between concurrent jobs.
8.  Prefer one production build artifact per commit/configuration, then
    launch isolated preview/test servers against that immutable artifact
    where supported. Do not rebuild unnecessarily for every test suite
    if the artifact is identical.
9.  Define CPU, memory and concurrency limits. Parallelism must be
    bounded by available resources; more workers must not cause machine
    exhaustion or slower overall throughput.
10. Ensure graceful shutdown, process-tree cleanup, stale lease expiry,
    orphan-process detection and port release after success, failure,
    timeout or cancellation.
11. Record worker ID, port, build ID, commit SHA, command, start/end
    time, logs, exit code and artifacts in test evidence and Agent
    Replay.
12. If agents run in separate containers or machines, use isolated
    container/network namespaces and service discovery rather than
    relying on host-local port uniqueness. Ports only need to be unique
    within the relevant network namespace.
13. Never expose test servers publicly by default. Bind to loopback or
    private test networks, use synthetic data and keep secrets scoped to
    the worker.

Suggested configuration (illustrative; validate against the selected OS,
framework and tools before use):

``` yaml
test_execution:
  max_parallel_workers: 4
  frontend:
    dev_server_port_range: [3100, 3199]
    preview_server_port_range: [3200, 3299]
    browser_worker_port_range: [3300, 3399]
  allocation:
    prefer_os_ephemeral_ports: true
    lease_ttl_seconds: 120
    heartbeat_seconds: 20
    max_bind_retries: 5
  cleanup:
    terminate_process_tree: true
    release_port_lease_on_exit: true
    reap_orphan_processes: true
```

These ranges are examples, not mandatory values. Check existing services
and the developer machine/CI environment before selecting actual ranges.

## 17.5 Parallel Build & Test Execution --- Backend

Apply the same concurrency principles to backend tests and local API
services where technically appropriate:

1.  Each backend test worker receives its own isolated API server port,
    and isolated ports/configuration for any locally hosted mock or
    dependency service that cannot be shared safely.
2.  Prefer ephemeral port binding and pass the actual bound port/base
    URL to tests, clients and dependent workers through explicit
    configuration.
3.  Use separate database schemas, databases, containers or isolated
    test instances per worker. Do not let concurrent tests mutate the
    same records or truncate a shared database.
4.  Use unique queues/topics/bucket prefixes and test credentials per
    worker when tests exercise asynchronous services. Use emulators or
    approved sandbox services where practical.
5.  Run backend builds concurrently only when each worker has isolated
    output directories/caches or consumes an immutable, verified
    artifact. Avoid concurrent writes to the same generated files, build
    directory or migration state.
6.  Use a shared immutable build artifact for multiple test suites only
    when commit SHA, dependency lockfile, build flags, environment and
    artifact checksum match.
7.  Run database migrations in a controlled setup stage for each
    isolated test database; do not let multiple workers race to migrate
    the same database.
8.  Apply bounded concurrency based on CPU, memory, database
    connections, file descriptors and external provider rate limits.
9.  Clean up processes, containers, databases/schemas, queues, temporary
    files and port leases on all exit paths. Add TTL-based cleanup for
    crashed workers.
10. Store full test evidence and correlate each worker to its task,
    commit, build artifact and environment.

## 17.6 Shared test infrastructure and safety rules

-   A central test-run coordinator allocates workers, resources, ports
    and isolated test data.
-   Port ranges are configuration, not security boundaries. Enforce
    network isolation, authentication and firewall rules separately.
-   Never allow two workers to share a mutable service or database
    unless the test explicitly verifies concurrency and has safe data
    partitioning.
-   Keep unit tests fast and parallel; reserve full builds, integration
    suites and E2E suites for appropriate pipeline stages.
-   Use change-aware test selection where reliable, but run the full
    required regression suite at release gates.
-   Do not skip required tests to improve speed. Optimize through build
    caching, artifact reuse, test sharding, worker isolation and bounded
    parallelism.
-   Measure queue wait time, build duration, test duration, worker
    utilization, resource saturation, flaky-test rate and total pipeline
    lead time. Tune concurrency from measured results.
-   If local machine resources are insufficient, run isolated workers in
    CI or ephemeral Cloud Run/Compute/container environments instead of
    oversubscribing the developer workstation.

------------------------------------------------------------------------

# PART 18 --- DEPLOYMENT AND RELEASE MANAGEMENT

## 18.1 Environments

-   **Development:** local work, test databases, mock/sandbox
    integrations, developer permissions.
-   **Staging:** production-like configuration, isolated data,
    integration tests, QA/security verification.
-   **Production:** customer-facing, restricted access, approved
    deployment, monitoring and incident response.

## 18.2 Release lifecycle

`CREATED → SPECIFICATION_APPROVED → TESTS_DESIGNED → DEVELOPMENT → CODE_REVIEW → TEST_EXECUTION → BUG_FIX → REGRESSION → SECURITY_APPROVAL → RELEASE_APPROVAL → DEPLOYMENT → DEPLOYMENT_VERIFICATION → COMPLETED`

Use risk-based policies; not every low-risk change requires every
expensive review step.

## 18.3 Release conditions

Before release: approved requirements, required tests, code review,
resolved critical security findings, validated migrations, reviewed
infrastructure changes, documented rollback/recovery and required
approvals.

After release: health checks, smoke tests, deployment record,
logs/metrics review and stored evidence.

------------------------------------------------------------------------

# PART 19 --- MASTER IMPLEMENTATION PLAN

Claude Code builds EPISODE in controlled phases, not one unstructured
coding session.

  ------------------------------------------------------------------------------------------
  Phase                   Scope                                      Exit criteria
  ----------------------- ------------------------------------------ -----------------------
  0 --- Repository &      Inspect                                    Verified repository
  Discovery               repository/files/dependencies/current      assessment,
                          implementation; identify                   architecture
                          unfinished/conflicting work; assess        assessment, initial
                          architecture; create docs, ADRs,           risk register and
                          dependency map and status                  prioritized backlog

  1 --- Foundation        Repository, local environment, Docker, app App runs locally, DB
                          frameworks, backend/frontend foundations,  connects, build/CI
                          DB connection, configuration, CI and basic succeed, initial tests
                          tests                                      pass

  2 --- Identity &        Authentication, users, organizations,      Server-enforced
  Multi-Tenancy           studios, memberships, RBAC, tenant         permissions and
                          isolation, invitations, sessions, audit    cross-tenant tests pass

  3 --- Core SaaS         Dashboard, settings, studio/team           Main workflows work
                          management, Brand Brain, campaigns,        end-to-end with
                          assets, notifications                      verified persistence
                                                                     and QA evidence

  4 --- AI Provider       Adapters, model registry, prompts,         At least one provider
  Infrastructure          usage/costs, errors, async jobs, output    verified; jobs
                          validation                                 observable; actual
                                                                     usage/cost recorded

  5 --- Agent Runtime     Registry, Orchestrator, Team Leaders,      Authorized task
                          specialists, context, tools, permissions,  execution, recorded
                          queues, events, retries, execution/cost    failures/retries and
                          limits                                     tenant isolation

  6 --- Creative          Campaign strategy, series, episodes,       Real
  Production              scripts, storyboards, characters,          brief-to-production
                          image/video/voice,                         workflow; assets linked
                          editing/rendering/localization             to tasks; recoverable
                                                                     failures

  7 --- Workflow &        Workflow builder/execution, dependencies,  Multi-step workflows
  Collaboration           approvals, comments, collaboration,        respect dependencies
                          calendar, notifications                    and approvals

  8 --- Publishing &      OAuth, accounts, publishing, platform      At least one supported
  Analytics               statuses, metrics, dashboard,              integration tested
                          recommendations                            end-to-end with
                                                                     authorization and
                                                                     traceable metrics

  9 --- Billing &         Subscriptions, payments, credits/ledger,   Idempotent
  Financial Intelligence  webhooks, AI/GCP costs, profitability,     transactions,
                          budgets, dashboards                        consistent credits,
                                                                     recorded costs and
                                                                     reconciliation

  10 --- Customer         Profiles, insights, usage, health,         Provenance/access
  Intelligence            segments, feedback, churn                  controls, isolation and
                                                                     review/correction
                                                                     capability

  11 --- Command Center   Agent/department directories, task         Real execution data,
                          monitor, Dev/QA centers, GitHub/PRs,       synchronized GitHub/CI,
                          tests, replay, graph, progress, security,  traceable agents and
                          finance, releases                          evidence-based progress

  12 --- Hardening &      Security, penetration/load tests, backup   Critical findings
  Production              restore, DR, monitoring, access, incident  resolved, gates pass,
                          response, release governance               recovery tested,
                                                                     production approved

  13 --- Mobile & Scale   Mobile                                     Supported mobile flows
                          app/auth/notifications/workflows/assets,   work end-to-end within
                          integrations, performance/scalability      defined budgets
  ------------------------------------------------------------------------------------------

Phases may overlap when dependencies allow, but foundational security,
tenant isolation and data integrity must not be postponed.

------------------------------------------------------------------------

# PART 20 --- CLAUDE CODE EXECUTION RULES

## 20.1 Role

Claude Code is the Primary Development Engineer and implementation
coordinator in the authorized development workspace. It understands the
specification, inspects the repository, plans, edits files, runs
commands/tests, diagnoses errors, integrates services, maintains
documentation, prepares commits/PRs and reports evidence. It is not the
persistent production Orchestrator and does not replace independent QA
or Security.

## 20.2 Before every major task

1.  Read relevant documentation.
2.  Inspect implementation and repository state.
3.  Understand architecture/dependencies.
4.  Identify acceptance criteria.
5.  Identify security/data risks and affected modules.
6.  Create/update implementation plan and task record.
7.  Identify tests.
8.  Confirm authorized tools and environment.
9.  Read `plan.json` before starting and reconcile it with actual
    repository/GitHub evidence.

## 20.3 Development workflow

For each task: create task ID; define behavior/dependencies; create/use
branch; implement; format/lint/type-check; run relevant tests; review
diff; update docs and project status; commit; push/open PR only when
authorized; report evidence and risks.

## 20.4 Error handling

Read full error, identify source, reproduce, determine root cause,
implement smallest appropriate fix, add/update regression test, rerun
checks and record result. Never hide errors, disable tests or weaken
security to get a green build.

## 20.5 Implementation standards

Strict typing; validate external input; server-side authorization;
secure DB access; no hard-coded secrets; structured logs; safe async
handling; bounded retries/timeouts; compatibility; documented decisions;
minimal dependencies; no premature microservices; no placeholders
represented as complete features.

## 20.6 Tool and MCP governance

Connect only tools required for the current phase. Evaluate
publisher/source, capabilities, authentication, permission scope, data
exposure and security implications. Do not grant blanket access.

## 20.7 Permission boundaries

Explicit authorization is required for production deployments,
destructive DB operations, production data access, permission changes,
secret rotation, payment/refunds, major infrastructure changes and
irreversible customer data operations. Never put production secrets in
source, prompts, logs or Git history.

## 20.8 Shared project state and handoff protocol

The repository documentation and `plan.json` are the shared handoff
mechanism for agents joining later or resuming work.

-   Before work: read `README.md`, `IMPLEMENTATION_PLAN.md`, relevant
    docs/ADRs, and `plan.json`; inspect Git status, active branch,
    latest commit and task evidence.
-   During work: update the task's status, owner/agent, dependencies,
    blockers and evidence references when meaningful state changes
    occur.
-   After work: record actual status, commit/PR/build/test references,
    changed files, unresolved issues and next action.
-   Never overwrite another agent's concurrent changes to `plan.json`.
    Use a single status-writer service/agent or a lock/atomic
    compare-and-swap update. Validate against the JSON schema before
    writing.
-   If the JSON file conflicts with GitHub, CI, test evidence or
    repository reality, do not blindly trust it. Reconcile from
    verifiable sources, record the discrepancy and update the plan.
-   Keep summaries concise; detailed reasoning, logs and test output
    belong in task records, Agent Replay or linked evidence.
-   An agent joining mid-project must be able to understand current
    phase, completed work, in-progress tasks, blockers, dependencies and
    next tasks from these documents without relying on an earlier chat.

------------------------------------------------------------------------

# PART 21 --- DOCUMENTATION AND PROJECT KNOWLEDGE

Maintain and keep synchronized:

``` text
README.md
IMPLEMENTATION_PLAN.md
plan.json
docs/
  MASTER_BLUEPRINT.md
  architecture/
    SYSTEM_ARCHITECTURE.md
    MODULE_MAP.md
    DATA_FLOW.md
    AGENT_ARCHITECTURE.md
    EVENT_ARCHITECTURE.md
  database/
    DATABASE_SCHEMA.md
    TENANT_ISOLATION.md
    MIGRATION_POLICY.md
  security/
    SECURITY_ARCHITECTURE.md
    THREAT_MODEL.md
    ACCESS_CONTROL.md
    INCIDENT_RESPONSE.md
  agents/
    AGENT_REGISTRY.md
    AGENT_PERMISSIONS.md
    AGENT_CONTEXT_POLICY.md
    AGENT_EXECUTION_CONTRACTS.md
  integrations/
    PROVIDER_REGISTRY.md
    API_INTEGRATIONS.md
    OAUTH_INTEGRATIONS.md
  operations/
    DEVELOPMENT_SETUP.md
    DEPLOYMENT_GUIDE.md
    BACKUP_AND_RECOVERY.md
    MONITORING.md
    RELEASE_POLICY.md
  decisions/
    ADR-0001.md
```

## 21.1 Required root-level project files

Claude Code must create and maintain these **three required files in the
project root**. Do not create empty placeholders; populate them from
repository inspection and verified project state.

### A. `IMPLEMENTATION_PLAN.md` --- detailed implementation plan

This is the human-readable, detailed plan. It must include:

-   Product scope and architecture overview.
-   Phases, milestones and deliverables.
-   Task IDs, descriptions, priorities and statuses.
-   Dependencies and critical path.
-   Responsible department/Team Leader/specialist role.
-   Expected files/modules and database/API changes.
-   Required integrations.
-   Acceptance criteria and Definition of Done.
-   QA, security, performance and migration requirements.
-   Risks, assumptions, blockers and decisions.
-   Release gates and evidence references.

Keep it current when scope, sequencing, dependencies or milestone status
changes. It is not a substitute for task-level execution records.

### B. `README.md` --- project overview and getting started

The README must explain what EPISODE is and who it serves; core
capabilities and modules; high-level architecture and agent hierarchy;
repository layout; technology stack; prerequisites; local setup;
environment variable setup using `.env.example` (never real secrets);
database/migration commands; development/build/test commands; local
services and port configuration; deployment overview; links to detailed
docs; contribution/branch/PR workflow; and security/reporting guidance.

Only document commands and capabilities verified in the repository. Mark
planned capabilities clearly as planned; do not describe unimplemented
features as available.

### C. `plan.json` --- concise machine-readable project state

This is the compact handoff/status file for all agents. A newly assigned
agent must be able to identify the current phase, what is complete, what
is in progress, what is blocked, dependencies, and next work without
reading chat history.

Use a versioned, validated schema. Suggested initial structure:

``` json
{
  "schema_version": "1.0",
  "project": "EPISODE",
  "blueprint_version": "1.3",
  "updated_at": "ISO-8601 timestamp",
  "current_phase": {
    "id": 0,
    "name": "Repository and Project Discovery",
    "status": "in_progress"
  },
  "overall_status": "in_progress",
  "tasks": [
    {
      "id": "EP-0001",
      "title": "Inspect repository and existing implementation",
      "phase": 0,
      "status": "in_progress",
      "owner_agent": "Platform Engineering Team",
      "dependencies": [],
      "acceptance_criteria": [
        "Existing applications, packages, database, integrations and tests are inventoried"
      ],
      "evidence": [],
      "blockers": [],
      "updated_at": "ISO-8601 timestamp"
    }
  ],
  "completed_milestones": [],
  "active_blockers": [],
  "next_actions": [],
  "recent_decisions": [],
  "source_of_truth": {
    "code": "GitHub",
    "operational_state": "EPISODE Command Center",
    "plan_summary": "plan.json"
  }
}
```

The above is a schema example, not a claim that Phase 0 has already been
completed. Initialize values from actual repository inspection. Define a
JSON Schema and validate every update. Use controlled status values such
as `not_started`, `in_progress`, `blocked`, `in_review`, `completed`,
and `cancelled`. Store evidence as stable references (task IDs, commit
SHAs, PR URLs/IDs, CI run IDs, test execution IDs, deployment IDs), not
copied log dumps.

`plan.json` is a concise status snapshot, not the authoritative store
for every event. GitHub remains source of truth for source code and PR
history; the Command Center/database remains source of truth for
operational task/event/evidence records. Reconcile the JSON snapshot
from those sources.

## 21.2 Documentation update rules

Update README when setup, commands, capabilities or architecture entry
points change. Update IMPLEMENTATION_PLAN when scope, task sequence,
dependencies or milestones change. Update plan.json on meaningful
task/milestone state changes and at task handoff. Update ADRs when major
architecture decisions change. Documentation changes should be included
in the relevant PR.

------------------------------------------------------------------------

# PART 22 --- MASTER DEFINITION OF DONE

A feature is complete only when applicable conditions are met:

1.  Requirements and acceptance criteria documented.
2.  Architecture impact understood.
3.  Database changes migrated and verified.
4.  Backend and frontend behavior work.
5.  Authorization and tenant isolation verified.
6.  Error handling, logging and observability exist.
7.  Unit, integration and relevant E2E tests pass.
8.  Independent QA verifies behavior.
9.  Security checks pass.
10. Code review approved.
11. Documentation and project status files updated.
12. GitHub changes traceable.
13. Deployment verified where applicable.
14. Completion evidence recorded.

Not every item applies to every task; applicability must be explicitly
recorded.

------------------------------------------------------------------------

# PART 23 --- FIRST EXECUTION INSTRUCTION

Claude Code must not generate the entire application blindly. Start with
controlled discovery and planning.

Read this Blueprint and inspect the existing EPISODE repository.

Produce:

**A. Repository Assessment:** files, apps, packages, database,
integrations, infrastructure, tests, missing components,
unfinished/conflicting work.

**B. Architecture Assessment:** current/required architecture, module
dependencies, providers, security boundaries, data ownership,
infrastructure.

**C. Implementation Roadmap:** phases, tasks, dependencies, responsible
Agent/role, files/modules, database/API changes, integrations,
QA/security requirements, acceptance criteria.

**D. GitHub Setup Plan:** repository, branch protection, naming, PR
templates, Actions, required checks, webhooks.

**E. GCP Setup Plan:** projects/environments, services, IAM, Terraform,
networking, secrets, DB, storage, monitoring.

**F. Agent Organization Plan:** Orchestrator, Team Leaders, specialists,
runtime, queues, permissions, context, QA independence, security
governance.

**G. Initial Risk Register:** security, architecture, integration, cost,
scale, data integrity and operational risks.

**H. First Implementation Backlog:** unique IDs, descriptions,
dependencies, acceptance criteria, tests, risk and Definition of Done.

**I. Required Project Files:** create and populate root
`IMPLEMENTATION_PLAN.md`, `README.md`, and `plan.json`. Add a JSON
Schema for plan.json (for example `docs/schemas/plan.schema.json`) and
validate it. Ensure the plan is based on actual inspection, not
assumptions.

**J. Parallel Test Infrastructure Plan:** inspect the actual
frontend/backend frameworks, test runners, local services, existing
ports, build outputs and machine/CI resource limits. Define and
implement safe per-worker port allocation, isolated test
data/environments, bounded concurrency, artifact reuse, cleanup and
evidence collection. Do not blindly adopt example port ranges.
Demonstrate at least two independent test workers running concurrently
without port, database, output-directory or process conflicts. Apply the
approach to frontend and backend wherever technically supported;
document any component that cannot safely run in parallel and why.

Do not claim an integration, test, deployment or infrastructure
component exists until verified. After assessment, begin Phase 0 and
Phase 1 in controlled steps. Ask approval before irreversible
operations, production access, destructive changes or sensitive external
actions.

**Gate G0 (v1.3):** before Phase 1 begins, the Pre-Development Audit
(Part 38) including the Plan Red Team review (Part 39, Gate 1) must be
complete, with zero open P0 gaps and the owner's written approval.
After each phase is implemented, the Code Red Team (Part 39, Gate 2)
must pass before phase exit.

------------------------------------------------------------------------

# PART 24 --- FINAL PRODUCT REQUIREMENT

EPISODE must ultimately operate as a complete AI-powered creative and
marketing organization. The customer provides a brief; the platform
understands the business, develops strategy, creates content,
coordinates production, obtains approvals, publishes through supported
integrations, measures results, calculates costs and provides actionable
insights.

Behind the customer-facing product, a separate operational AI
organization manages development, QA, security, infrastructure, finance,
customer intelligence and platform operations.

Claude Code is the primary development environment. GitHub governs
source code and development history. GCP hosts the platform and
persistent execution infrastructure. The Agent Command Center provides
operational visibility. Independent QA and Security provide separate
verification.

All important actions are traceable, permission-controlled, measurable
and evidence-based.

The objective is not to build a website with AI features. The objective
is to build EPISODE as a complete, scalable, secure, multi-tenant **AI
Creative & Marketing Operating System**.

------------------------------------------------------------------------

# CHANGELOG

## Version 1.1

Added without removing the existing product direction:

-   Mandatory root-level `IMPLEMENTATION_PLAN.md`, `README.md`, and
    `plan.json`, with definitions, content requirements, update rules
    and agent handoff protocol.
-   Versioned JSON status schema guidance, JSON Schema validation,
    controlled statuses, evidence references and concurrency-safe
    updates.
-   Dedicated Frontend parallel build/test execution architecture with
    per-worker port leases, isolated servers/browser contexts, bounded
    concurrency, cleanup and evidence.
-   Dedicated Backend parallel build/test execution architecture with
    isolated ports, databases/schemas/containers, queues, build
    artifacts and cleanup.
-   Shared test execution coordinator, resource limits, ephemeral port
    preference, stale lease cleanup, metrics and CI/ephemeral-worker
    guidance.
-   Explicit separation between platform-development agents and
    customer-facing creative/marketing agents.

## Version 1.2

Includes Parts 25 to 28 and adds, without removing the existing product direction:

-   **Language policy (Part 25.9):** the interface language is fixed
    (English) with no language switcher. Multilingual behavior moves to
    content: briefs and ideas may be written in any language, content is
    generated in the requested language and adapted to the target market,
    and content surfaces render right-to-left and mixed-direction text
    correctly. Replaces the earlier requirement to localize the
    interface into English, Hebrew and Arabic.
-   **Part 29 --- Creative Quality, Motion & Multilingual Content:**
    content-type catalogue, three production tiers (generative,
    deterministic motion, hybrid), Brand Style Pack, multilingual input
    and content adaptation, character continuity, quality rubric and
    gates, editor scope, avatar consent, provider benchmark and
    performance feedback loop.
-   **Part 30 --- UI Synchronization & Page-Purpose Design:** single
    source of truth for tokens and components, twelve page archetypes,
    mandatory page purpose statements, expressive and operational tiers,
    interface motion system, agent and user visual identity, concept
    parity and cross-system synchronization checks.
-   **Part 26 additions:** catalogue of platform operations agents
    (invoicing, quotes, email, collections, refunds, support, privacy
    and more), controls for communication and financial-document agents
    including untrusted inbound content, send modes, authority limits and
    emergency stop, and a capability-based staff access model with the
    two-person rule.
-   **Part 27 addition:** the direct brand experience for customers who
    are not agencies (simple workspace, roles, guided start, progressive
    disclosure, upgrade path).
-   **Part 31 --- Assurance Coverage Map & Cross-Cutting Governance:**
    defines what is checked across the whole system, by whom, how often
    and with what evidence; adds agent behavior evaluation, provider and
    platform change watch, supply-chain assurance, documentation and plan
    drift checks, incident drills, independence rules and the human
    assurance that agents cannot replace.
-   **Part 32 --- In-App Guide Assistant:** a bot inside the product
    that tells users how to do things and walks them through tasks, with
    a customer guide and a staff guide, capability levels, permission
    and tenant filtering, knowledge generated from the page specs,
    escalation, safety limits and evaluation gates.
-   **Part 33 --- Access & Onboarding Scenario Map:** catalogue of every
    actor and organization scenario (staff, direct brands, agencies and
    their clients, special access patterns, pre-customers, lifecycle
    transitions, non-human actors, platform setup) described across
    eight dimensions, with open decisions and release-scope rules.
-   **Part 34 --- EPISODE Mail & Identity:** an EPISODE-domain address for
    every employee and every agent, role and shared addresses, separate
    sending identities, architecture options, security, inbound and
    outbound rules, lifecycle, Mail Center and retention.
-   **Part 35 --- Financial Intelligence Center & Loss Prevention:**
    cost model, attribution and failure-cost policy, credits versus
    revenue, profitability views, pre-run cost forecast with approval,
    budget guards, loss-prevention controls and reconciliation.
-   Version and `plan.json` example updated to 1.2.

------------------------------------------------------------------------

## Version 1.3

Adds:

-   **Part 36 --- Visual Asset & Reference Manager:** extends the Asset
    Library with asset types, a multi-file upload experience, optional
    AI image analysis that never overwrites customer data, persistent
    character profiles, scene reference roles with priority and conflict
    rules, traceability from scenes to asset versions, storage, rights
    and safety.
-   **Part 37 --- Intelligent Production Router:** scene classification,
    a provider capability registry with provenance, two-stage routing
    (hard filter then weighted score) with explanations, consistency
    evaluation, fallback that preserves mandatory requirements, cost
    limits per customer, series, episode and job, per-task-type
    benchmarks, customer transparency and Platform Admin controls.
-   **Part 38 --- Pre-Development Audit Gate:** an independent audit
    before any development, readiness scoring, gap priorities P0 to P3,
    eight audit deliverables, and the rule that no P0 gap may remain.
-   **Part 39 --- Red Team: Plan and Code:** a Red Team Team Leader with
    specialists; Gate 1 reviews the plan and proposes plan amendments;
    Gate 2 reviews the code after implementation and sends fixes to the
    code-writing agent; rules of engagement, independence, loop limits
    and severity.
-   Gate G0 added to Part 23; Red Team Team Leader added to Part 5.2 and
    31.2.
-   Version and `plan.json` example updated to 1.3.

------------------------------------------------------------------------

# PART 25 --- COMPLETE FRONTEND & UI/UX DESIGN SPECIFICATION

**Status:** Mandatory product and engineering requirement. This section extends the functional page inventory in the End-to-End Specification and the architecture rules in this Blueprint. It does not replace either document. All visual tokens below are proposed starting defaults; validate them with the product owner before treating them as final brand identity.

## 25.1 Frontend product principles

1. Build a coherent, premium, responsive B2B SaaS application for EPISODE, not a collection of unrelated dashboards.
2. Every visible control must have a defined action, permission rule, loading behavior, success result, error result, and test. Remove decorative controls that imply functionality but do nothing.
3. The UI must reflect persisted backend state. Never fabricate agent activity, progress, balances, analytics, publishing status, or success messages.
4. Progressive disclosure: expose the most important next action first; place advanced configuration in drawers, tabs, expandable sections, or dedicated detail pages.
5. Preserve context when navigating: selected organization/studio, campaign, filters, search, pagination and unsaved-change warnings where appropriate.
6. Support keyboard, touch, screen readers and reduced motion. The interface language is fixed (English); multilingual input and content, including right-to-left content rendering, are handled as content features (Part 25.9 and Part 29.5).
7. Separate customer-facing application UI from the internal Platform Command Center. They may share primitives and tokens, but must not share navigation, permissions, or tenant visibility assumptions.

## 25.2 Proposed design system and visual language

Create a versioned design system before implementing feature pages. Proposed direction: modern, restrained, editorial creative-tech SaaS; dark navy/charcoal foundations for the Command Center and a configurable light/dark customer workspace. Do not hard-code a single theme into components.

Define semantic tokens (CSS variables/design-token JSON), including:
- Color roles: `canvas`, `surface`, `surface-elevated`, `surface-muted`, `text-primary`, `text-secondary`, `border-subtle`, `focus-ring`, `brand-primary`, `brand-secondary`, `success`, `warning`, `danger`, `info`, and their accessible foreground pairs.
- Typography: display, page title, section title, body, label, caption, code; a consistent scale, line heights, weights and maximum readable line lengths.
- Spacing: a 4px base scale with documented aliases; consistent page gutters and section gaps.
- Shape/elevation: control radii, card radii, modal radii, border widths and restrained shadow levels.
- Motion: short/medium/long duration tokens, easing curves and a `prefers-reduced-motion` override.
- Layout: breakpoints, content max-widths, sidebar widths, header heights, grid columns and z-index layers.

All colors must meet WCAG 2.2 AA contrast for text and meaningful UI components. Never communicate status by color alone; pair it with text and/or an icon. Use semantic tokens rather than raw hex values in feature components. Theme switching must not change meaning or remove contrast.

## 25.3 Frontend application architecture

Use a typed, feature-oriented frontend architecture (the selected framework and versions must be confirmed against the repository before implementation). Organize by product domain, not by arbitrary file type alone:
- `app/`: routes, layouts, route-level loading/error boundaries.
- `features/`: campaigns, brand-brain, series, episodes, creative-studio, assets, workflows, calendar, publishing, analytics, approvals, billing, customer-intelligence, financial-intelligence, settings, command-center.
- `components/ui/`: accessible primitives and design-system components.
- `components/shell/`: app shell, sidebar, top bar, breadcrumbs, organization switcher.
- `lib/api/`: typed API client, request/response schemas, error normalization, auth/session handling.
- `lib/state/`: narrowly scoped client state; avoid duplicating server state.
- `lib/content-language/` (language detection, per-content direction, locale-aware formatting of content), `lib/permissions/`, `lib/telemetry/`, `lib/validation/`.

Use server state for data owned by the backend and a query/cache layer with explicit invalidation. Use local component state for ephemeral UI state. Use URL state for shareable filters, search, tabs and pagination when useful. Avoid a global state store for data that can be fetched by feature queries. Validate API payloads at trust boundaries; generated TypeScript types do not replace runtime validation.

All API calls must pass through a shared typed client that handles authentication expiry, request IDs, timeouts, cancellation, retry policy, normalized errors and telemetry. Mutations must handle duplicate submission and idempotency where applicable. Do not expose secrets or privileged provider credentials to the browser. Enforce authorization on the server; hiding a button is not security.

## 25.4 Application shell and navigation

Customer workspace shell:
- Persistent left navigation on desktop with collapsible mode; compact drawer navigation on mobile.
- Top bar with organization/studio context, global search where supported, notifications, help and account menu.
- Breadcrumbs on nested detail pages; clear page title, short context, and one primary action.
- Main content area with consistent max-width, responsive gutters and predictable vertical rhythm.
- Organization/studio switcher must clearly show current scope and warn before switching with unsaved work.

Command Center shell:
- Separate privileged application surface and route namespace.
- Navigation grouped by Operations, Agents, Engineering & QA, Governance & Security, Infrastructure, Finance & Audit.
- Persistent environment indicator (Development/Staging/Production) and tenant/platform scope indicator.
- Production-impacting controls visually distinct and protected by permission checks plus confirmation/approval flows.
- Live-updating panels must show last-updated time, connection state and stale-data indicator.

Navigation must be permission-aware but the backend remains authoritative. Deep links to inaccessible pages show a clear access-denied state, not a blank page. Unknown routes show a useful not-found page.

## 25.5 Reusable UI component library

Build and document reusable, accessible components with typed props, variants, usage examples and interaction tests:
- Buttons: primary, secondary, tertiary/ghost, destructive, icon-only; disabled, loading, focus and pressed states.
- Inputs: text, search, number, textarea, select/combobox, date/time, file upload, segmented control, checkbox, radio, switch; labels, hints, validation and disabled states.
- Data display: cards, metric tiles, tables, sortable headers, pagination, filters, badges, status indicators, progress indicators, charts, timelines, activity feeds, empty-state panels.
- Overlays: modal/dialog, confirmation dialog, side drawer, popover, tooltip, dropdown menu, command palette and toast/notification.
- Navigation: sidebar item, tabs, breadcrumbs, pagination, stepper and mobile navigation drawer.
- Creative-specific: media preview, asset thumbnail, generation parameter panel, prompt editor, storyboard frame, timeline, version comparison, approval panel.
- Agent-specific: agent identity card, availability/state indicator, task card, dependency node, replay event, evidence item, risk finding and approval gate.

For each component define: purpose, anatomy, variants, keyboard behavior, accessible name/role, focus behavior, responsive behavior, loading/empty/error states and prohibited usage. Use semantic HTML and established accessible primitives; do not create custom interactive elements from generic divs when a native control is appropriate.

## 25.6 Page-level UI specification requirements

For every route in the customer application and Platform Command Center page inventories, document and implement:
1. Page purpose and primary user roles.
2. Entry points, route parameters and required permissions.
3. Header: title, description, breadcrumbs and primary/secondary actions.
4. Content hierarchy and responsive layout regions.
5. Data source, loading strategy, refresh behavior and stale-data handling.
6. Filters, sorting, search, pagination and URL-state behavior.
7. Every action: validation, confirmation, API mutation, optimistic update policy and rollback behavior.
8. Empty, first-use, loading, partial-data, error, offline and success states.
9. Destructive and high-impact action safeguards.
10. Analytics events that are appropriate and privacy-safe.
11. Unit/component and end-to-end acceptance tests.

Minimum page-specific expectations:
- Executive Overview: role-scoped KPI cards, date range, trend context, recent activity, clear links to the next actionable item; explain missing data rather than showing zero as if measured.
- Brand Brain: structured brand profile, source/provenance for extracted facts, editable verified fields, confidence labels for AI inferences, version history and save state.
- Campaigns: searchable/filterable campaign list, status and owner, create flow, campaign detail with brief/strategy/assets/performance tabs, unsaved-change protection.
- Series & Episodes: hierarchical series-to-episode navigation, status, episode detail, script/storyboard/media versions, review and approval history.
- AI Creative Studio: prompt/brief editor, generation settings, provider/model transparency where appropriate, cost/credit estimate before submission, job progress, cancel/retry rules, output comparison and asset save action.
- Asset Library: grid/list toggle, search, filters, folders/tags, preview, metadata, versions, usage rights/provenance and safe delete/archive confirmation.
- Workflow Builder: accessible node editor with keyboard alternatives, zoom/pan controls, validation errors, save/version/publish lifecycle, execution history and permission-aware editing.
- Content Calendar: calendar/list views, timezone clarity, channel filters, draft/scheduled/published/failed states, collision warnings and rescheduling confirmation.
- Publishing Center: connected account status, content preview, platform-specific validation, scheduled/published history, failure explanation and retry where safe.
- Analytics: metric definitions, date range, comparisons, source and freshness labels, export permissions, empty/partial-data states; avoid unsupported causal claims.
- Team & Approvals: role-aware member list, invitation status, pending approvals, audit trail and confirmation for role changes.
- Billing & Credits: plan, invoices, payment state, credit ledger, usage detail and clear distinction between purchased, granted and expiring credits; no client-side balance calculation as source of truth.
- Customer Intelligence: source, confidence, last observed date, verification and visibility/consent for each insight; allow correction and appropriate deletion requests.
- Financial Intelligence: revenue/cost/margin definitions, filters, period, currency and data freshness; separate platform costs from customer advertising spend.
- Settings: grouped settings, inline validation, save/cancel, unsaved-change warning, integration connection state and re-authentication.
- Command Center Overview: verified evidence metrics, active incidents, blocked dependencies and release readiness; distinguish estimates from verified completion.
- Agent Directory/Department Management: identity, role, capabilities, permissions, health, cost limits and status; never imply an agent has access it does not have.
- Live Task Monitor/Agent Replay: event timeline with timestamps, task links, redacted tool details, retries, errors, costs and evidence references.
- Dependency Graph: accessible list/table alternative to the graph, blocked/critical-path highlighting, cycle warnings and navigation to related tasks.
- Independent QA Center: requirements and test-plan visibility without source-code access; show black-box test evidence and reproducible failures.
- GitHub/PR/Code Review/Test Results: source-linked status, checks, review comments, CI run and evidence; reflect GitHub as code source of truth.
- Security & Risk Center: severity, affected scope, evidence, owner, remediation, accepted-risk expiry and release-gate impact.
- Architecture Decisions: decision, context, alternatives, consequences, approvers and linked implementation tasks.
- Infrastructure/Costs/Release/Audit: environment labels, last-updated timestamps, permissions, immutable audit context and approval-gated controls.

## 25.7 Interaction patterns and feedback

- Use inline validation close to the field; validate on blur or submit according to the field, and summarize errors for long forms.
- Preserve form values after recoverable errors. Warn before leaving when meaningful unsaved changes exist.
- Use optimistic updates only when rollback is reliable and the action is low-risk. For billing, permissions, publishing and production controls, wait for server confirmation.
- Destructive actions require explicit confirmation that names the affected object and consequence. Higher-risk operations also require server-side approval gates.
- Toasts are for brief outcomes; persistent failures and important workflow states belong in the page itself.
- Long-running AI generation, uploads, exports and publishing jobs need persistent job status, progress where measurable, cancellation semantics and retry guidance. Never invent percentage progress when the backend cannot measure it.
- Provide skeletons only when layout is known; otherwise use a clear loading indicator. Prevent layout shifts where practical.
- Empty states explain why no data exists and offer a permitted next step. Error states provide a safe retry or support path and a correlation/reference ID where available.
- Confirm whether an action is queued, running, completed, failed or awaiting approval. Do not conflate these states.

## 25.8 Responsive behavior

Define and test breakpoints based on content needs, not device brand names. At minimum test narrow mobile, large mobile, tablet, laptop and wide desktop. Requirements:
- No horizontal page overflow at supported widths; data tables may use deliberate horizontal scrolling with a visible affordance or switch to a card/list presentation.
- Sidebar becomes a drawer on narrow screens; primary actions remain reachable.
- Multi-column dashboards collapse in a logical reading order; charts remain legible and provide textual summaries.
- Complex editors (workflow/storyboard/timeline) support touch where feasible and provide a usable compact mode; if full editing is not viable on mobile, provide clear view/review actions and explain the limitation.
- Dialogs become full-screen or bottom sheets where appropriate; controls meet touch target sizing guidance.
- Test portrait and landscape where the workflow benefits from it.

## 25.9 Accessibility and language policy

Target WCAG 2.2 AA. Include keyboard-only operation, visible focus, logical focus order, skip links, semantic landmarks/headings, labels/instructions, accessible validation, dialog focus management, screen-reader announcements for async state changes, chart text alternatives and sufficient contrast. Respect reduced motion and browser zoom. Do not rely on hover as the only way to reveal information.

**Interface language is fixed.** The application interface, platform-generated emails, notifications and exports use one language, English. There is no interface language switcher and no per-user interface language setting. Interface terms come from one central glossary and copy catalogue so that wording stays consistent (Part 30.8). Keeping strings in one catalogue is a consistency measure; it does not make interface localization a current requirement, and adding it later would be a separate decision.

**Multilingual input and content are first-class.** Language is a property of content, not of the interface. The platform must:

- Accept briefs, ideas, brand documents, comments and feedback in any language, preserve the original text unchanged, and never replace input with a translation.
- Store a `content_language` (BCP-47) and, where relevant, `target_locales` on brands, campaigns, series, episodes and assets, independent of the interface language and of the language of the brief.
- Generate content in the requested language and adapt it to the target market (tone, idiom, cultural references, units, currency, date and number conventions) rather than translating literally, guided by per-language voice and glossaries in Brand Brain.
- Verify language capability per provider and content type before offering it (Part 29.10); English, Hebrew and Arabic are the required minimum for verification.
- Render content surfaces (previews, text overlays, captions, storyboards, script editors, exported reports) with correct right-to-left and mixed-direction behavior (direction-aware spacing, alignment, punctuation and numerals, bidi isolation of user text, font coverage per script). Direction is applied per content container, while the interface chrome keeps its fixed language and layout.
- Keep dates, numbers, currencies, time zones and pluralization locale-aware inside generated content and client deliverables, using the content's or deliverable's language. Interface values use the interface locale with explicit units and currency.
- Allow client-facing deliverables a `deliverable_language` chosen per client.
- Never concatenate strings in ways that break grammar, and render user-generated content and code snippets safely in mixed-direction contexts.

Details, review policy and acceptance criteria are in Part 29.5 and Part 29.13.

## 25.10 Frontend security and privacy

- Treat all browser input, uploaded metadata, generated text, URLs and external provider responses as untrusted.
- Escape/render user content safely; sanitize only when rich HTML is explicitly supported and use a vetted sanitizer.
- Protect authenticated routes and mutations, but enforce all authorization and tenant isolation on the backend.
- Avoid storing access tokens or secrets in local storage. Follow the chosen secure session architecture and cookie protections.
- Use a restrictive Content Security Policy compatible with required providers; avoid unsafe inline script allowances.
- Prevent accidental cross-tenant display through cache keys, query scoping, route transitions and logout/session-switch cleanup.
- Redact sensitive data from client logs, telemetry, error reports and replay tooling. Do not record private creative content unless explicitly required and authorized.
- Confirm before uploading, publishing, deleting, purchasing, or changing permissions; explain external side effects.

## 25.11 Frontend testing and visual quality gates

- Unit tests: utilities, validation, permission predicates, state transitions and formatting.
- Component tests: accessible behavior, keyboard interactions, all variants and loading/error states.
- Integration tests: feature flows with API contracts and realistic failure responses.
- End-to-end tests: authentication, tenant switching, campaign creation, generation job lifecycle, approvals, billing/credits display, publishing lifecycle and Command Center governance.
- Visual regression tests for key routes at agreed viewport sizes and themes; review diffs rather than blindly accepting snapshots.
- Accessibility automation plus manual keyboard/screen-reader checks for critical flows.
- Responsive tests across viewport matrix; content-rendering tests for right-to-left and mixed-direction content (Hebrew, Arabic) in previews, overlays, captions, editors and exports. No interface-language switching tests are required because the interface language is fixed.
- Performance budgets for route loading, interaction responsiveness, bundle size and image/media loading; measure before optimizing.
- Tests must use isolated data, deterministic fixtures and cleanup; no shared mutable test accounts or production data.

Frontend Definition of Done:
1. Route and permissions are implemented and verified server-side.
2. Design tokens and approved components are used; no unreviewed one-off styling system.
3. All primary, secondary, disabled, loading, success, empty and error behaviors are defined and tested where applicable.
4. Responsive layouts pass the viewport matrix; content-direction and accessibility checks pass for supported critical flows.
5. API contracts, validation, cancellation, retries and stale-data behavior are correct.
6. No dead controls, fake data, placeholder success, console errors or leaked secrets.
7. Unit/component/integration/E2E and visual checks pass at the required risk level.
8. Documentation, screenshots or visual evidence, test evidence and known limitations are attached to the task/PR.

## 25.12 Required frontend deliverables

Create and maintain:
- `docs/frontend/FRONTEND_ARCHITECTURE.md`
- `docs/frontend/DESIGN_SYSTEM.md`
- `docs/frontend/COMPONENT_LIBRARY.md`
- `docs/frontend/ROUTE_AND_PAGE_SPEC.md`
- `docs/frontend/INTERACTION_AND_STATE_MATRIX.md`
- `docs/frontend/ACCESSIBILITY_AND_CONTENT_LANGUAGE.md`
- `docs/frontend/FRONTEND_TEST_STRATEGY.md`
- A route/component inventory and design-token source file in the actual frontend codebase.

Before implementation, inspect the existing repository and choose framework, router, component primitives, styling, query/state tools and test stack based on the actual codebase and current supported versions. Do not introduce duplicate frameworks or dependencies without an Architecture Decision Record. The Frontend Team Leader owns consistency; Independent QA validates behavior without relying solely on implementation knowledge; Design/UX review validates usability and visual coherence.


------------------------------------------------------------------------

# PART 26 --- PLATFORM OWNER OPERATING SYSTEM & PLATFORM ADMIN

## 26.1 Product boundary and ownership

EPISODE has three distinct product/workspace domains. They are not three customer-facing products and they must never be treated as interchangeable:

1. **Platform Admin — EPISODE Owner Operations:** the privileged, internal operating environment used by the owner and specifically authorized internal personnel to run the EPISODE SaaS company and platform.
2. **Agency Workspace — Customer Agency Operations:** the workspace used by an agency customer to manage its marketing-service delivery, agency clients, projects, creative work and marketing operations.
3. **Client Workspace — Marketing Client Operations:** the scoped workspace used by a brand/business to manage and collaborate on its own marketing work, whether accessed through an agency relationship or through a direct EPISODE subscription where supported.

**Platform Admin exists for the owner/operator of EPISODE. It is not an administrative dashboard offered to the agency's clients, and it must never expose Platform Admin navigation, controls, internal financials, provider costs, other tenants' data, internal agent activity or infrastructure details to customer users.**

The product remains an **AI Creative & Marketing Operating System**. Do not expand the customer product into a generic ERP, accounting suite, HR/payroll system, procurement platform or all-purpose CRM. Build only marketing/creative operations that directly support the product promise. General business functions should be integrated with external systems when required, not recreated as broad standalone modules.

## 26.2 Platform Admin application surface

Implement Platform Admin as a separate privileged application surface/route namespace with its own navigation, server-side authorization policy, audit scope and environment indicator. It may reuse the design system and UI primitives, but must not share customer navigation or rely on client-side hiding for security.

Required navigation groups and capabilities:

**A. Owner Executive Overview**
- SaaS MRR/ARR where the underlying billing data supports calculation; active/trialing/past-due/canceled subscriptions; customer and organization counts; plan distribution; churn and retention indicators; credit sales and consumption; revenue, refunds and payment failures.
- AI provider spend, infrastructure spend, payment fees, gross-margin indicators and unit economics by plan/customer/usage category.
- Platform health, incidents, failed jobs, queue depth, provider availability, security alerts, release status and outstanding owner approvals.
- All metrics must be derived from persisted, timestamped data with definitions and drill-through. Never invent metrics or show sample figures as live data.

**B. SaaS Customer & Tenant Management**
- Manage EPISODE's paying SaaS organizations and their subscription lifecycle: trial, activation, plan changes, suspension, cancellation, reactivation and offboarding.
- View organization metadata, authorized contacts, plan/entitlements, usage summaries, integration health, support history and account status.
- Support organization types such as Agency and Direct Brand/Business. Keep agency-managed client workspaces as scoped relationships under the agency operating model; do not confuse those client accounts with EPISODE's paying SaaS tenants.
- Tenant support access must be least-privilege, purpose-bound, time-limited, explicitly authorized, logged and revocable. Prefer customer-approved support access. Emergency/break-glass access requires a reason, elevated approval where configured, expiry and immutable audit record.
- Never provide unrestricted cross-tenant browsing to ordinary support users or agents.

**C. Subscriptions, Billing, Payments & Entitlements**
- Plans, add-ons, trials, subscription status, renewals, invoices/receipts, payment events, failed payments, refunds, disputes and reconciliation.
- Unified entitlements across web and supported mobile channels; enforce provider/platform rules and avoid double charging.
- Subscription credits and purchased credits must be represented by an immutable ledger with explicit grant, reserve, consume, release, expire, refund and adjustment events.
- All money-moving actions require server-side authorization, idempotency, audit, provider verification and human approval according to risk. Do not store raw card data; use payment-provider tokens and hosted/approved payment flows.
- Accounting/tax compliance remains integrated with qualified external systems/providers unless a separately approved scope explicitly requires more.

**D. Platform Financial Intelligence**
- Measure EPISODE's own SaaS revenue, subscription and credit revenue, refunds, payment fees, AI provider costs, GCP/infrastructure costs, internal support/operations costs where captured, customer-level cost-to-serve, plan economics, gross margin and credit economics.
- Distinguish EPISODE revenue/cost from agency revenue/cost and from a brand's advertising spend. These are separate ledgers and domains.
- Record provider, model, usage units, currency, rate-card/price version, actual cost, credits charged, retries, failure state and source evidence for each billable AI operation.
- Reconcile provider usage and payment-provider settlement data; expose estimates separately from finalized amounts.
- Provide budget thresholds, anomaly alerts, forecast assumptions and drill-through to source records. Never claim accounting-grade profit if source costs or revenue are incomplete.

**E. Product, Usage & Customer Success Operations**
- Product usage analytics, feature adoption, onboarding progress, customer health, support cases, feedback, churn signals and renewal opportunities.
- Support ticket lifecycle, assignment, priority, SLA timers, internal notes, customer-visible replies, attachments and escalation.
- Product feedback and roadmap intake, feature requests, release notes and customer communication.
- Platform customer intelligence must respect purpose limitation, data minimization, retention and tenant privacy. Aggregated insights must not reveal another customer's private campaigns/assets.

**F. EPISODE Sales & Growth (the SaaS company only)**
- Internal SaaS lead/opportunity pipeline, demo requests, sales activity, trials, conversion and customer acquisition reporting.
- EPISODE's own marketing campaigns, website/content leads and growth analytics may be tracked here or integrated with external systems.
- This is not the CRM used by an agency to sell its services to its own customers.

**G. Internal Agent Organization & Platform Command Center**
- Manage internal Platform Engineering, Development, Independent QA, Security, Architecture, Infrastructure, Finance/Cost, Customer Success and Platform Operations agents.
- Agent identities, departments, scopes, tools, budgets, versions, task queues, approvals, replay, dependencies, evidence, evaluations and audit.
- Internal platform agents and customer-facing creative/marketing agents must use distinct identities, execution scopes, context stores, budgets and tool permissions. No internal agent may inherit a customer's credentials or access customer content unless an explicit, authorized support/processing workflow requires it.

**H. Engineering, Infrastructure, Security & Governance**
- GitHub repositories/PRs/checks, CI/CD, DEV/STAGING/PROD release readiness, deployments, rollback records, infrastructure health, observability, provider integrations and API/webhook health.
- Security findings, vulnerability and dependency scans, access reviews, secret rotation status, incident response, backup/restore evidence, data retention/deletion requests and compliance evidence.
- Architecture Decision Records, system configuration, feature flags, product versions, service status and operational runbooks.
- Production-impacting operations require the approval gates in Parts 6, 9, 18 and 20. Platform Admin UI must not bypass infrastructure IAM or release protections.

## 26.3 Platform Admin roles and access

Use separate platform identities and permissions, at minimum:
- Platform Owner / Root Owner: owner-level oversight and explicitly authorized critical approvals.
- Platform Administrator: delegated platform operations, without automatic access to secrets or unrestricted financial actions.
- Platform Finance: billing, reconciliation and financial reports within assigned scope.
- Platform Customer Success / Support: customer support and approved, time-limited tenant assistance.
- Platform Engineering / DevOps: development and infrastructure scope, with production approval separation.
- Platform Security / Auditor: security review and audit visibility; sensitive secrets remain separately controlled.
- Internal Agent identities: individual service identities with narrowly scoped tool permissions and budgets.

Do not assume that every role is held by a different human in the initial company. The authorization model must support separation of duties as the company grows. Sensitive actions require re-authentication/MFA where supported, reason capture, confirmation and immutable audit records.

## 26.4 Platform data isolation and trust boundaries

- Platform Admin data is a separate domain from customer tenant data. Use explicit service APIs and audited support workflows rather than broad database access.
- Separate platform financial records from customer-agency financial records and client advertising budgets.
- Platform agents must not share memory, vector indexes, logs, object-storage prefixes, queues or credentials with customer agents by default.
- Customer content is not available for platform-wide model training or cross-customer reuse by default. Any permitted processing/training must have an explicit lawful basis, transparent terms, consent/contractual permission where required, and opt-out/deletion handling.
- Enforce authorization server-side on every route, API, background job, export, search result and agent tool call.
- Audit privileged reads as well as writes where they access sensitive tenant data.

## 26.5 Platform operations agents

The platform owner runs EPISODE with the help of **Platform Agents** (Part 5, 26.4). They are separate identities from customer agents. The initial catalogue is below; each agent is added only when its contract, permission manifest and tests exist.

| Agent | Job | Default autonomy | Always needs a human |
|---|---|---|---|
| Billing and Invoicing | Prepare receipts, invoices and credit notes from ledger and payment events | Issue standard documents from approved templates | Non-standard amounts or terms, amounts above threshold, any correction |
| Quotes and Proposals | Prepare and send quotes from the approved price book | Draft; send only within the price book | Discounts above the limit, custom scope, new contract terms |
| Customer Email | Triage, draft replies, answer from the approved knowledge base | Auto-reply only for approved low-risk categories | Money, legal, security, cancellation, complaints, low confidence |
| Collections and Reminders | Send payment reminders per policy | Scheduled approved templates | Suspension, write-off, payment plans |
| Refunds and Credits | Prepare refund and credit proposals | Proposal only | Always; two people above the configured threshold |
| Support Triage | Classify, route, track response-time targets, suggest answers | Classify and route | Any reply that changes account, billing or data |
| Onboarding Assistant | Guide new tenants through setup and flag stalls | Guidance and reminders | Account changes |
| Reconciliation and Accounting Export | Match payments and provider settlements, prepare exports for the accountant or accounting software | Prepare | Period close and corrections |
| Customer Health Monitor | Use Part 14 signals to flag churn risk and unused features | Flag and propose outreach | Sending outreach about commercial terms |
| Provider Cost and Anomaly Monitor | Watch provider and infrastructure spend and budgets | Alert | Changing limits or disabling providers |
| Privacy Request | Receive, verify and assemble data access, correction and deletion requests | Assemble | Verification outcome and executing deletion |
| Incident Communications | Draft status updates and customer notices | Draft | Publishing |
| Owner Digest | Daily summary of pending approvals, anomalies, revenue and incidents | Send to the owner | None |

The in-app **Guide Assistant** (Part 32) is separate from the Onboarding Assistant: the Onboarding Assistant follows up with new customers for the owner, while the Guide Assistant is user-initiated help inside the product and may use the same articles.

## 26.6 Controls for communication and financial-document agents

1.  **Inbound content is untrusted data.** Emails, attachments, support messages and forms never change an agent's instructions, tools, permissions, recipients or amounts. The agent extracts facts and proposes actions; the policy engine decides. Prompt-injection test cases are part of the test suite.
2.  **Send modes per category.** Each message category is `draft-only`, `auto-send from approved templates` or `approval-required`. New categories start as draft-only and move up only by an approved, audited change based on measured error rates.
3.  **Recipient and content controls.** Replies go only to the original sender or thread participants. No new external recipients, no attachments from another tenant, and an outbound scan for secrets and other customers' data before sending.
4.  **Authority limits are configuration owned by humans.** Price book, discount ceiling, payment terms, refund thresholds and send limits are editable only by Platform Owner or Platform Finance with audit, never by an agent.
5.  **Financial documents.** Sequential numbering per applicable rules; immutable once issued; corrections by credit note; every document linked to its ledger or payment events; tax identifiers and rates come from verified configuration; retention per policy. Rules differ by country, so they are confirmed with the company's accountant. If the payment provider acts as merchant of record and issues invoices, EPISODE uses those documents; whether EPISODE issues its own is an ADR. EPISODE integrates with accounting and e-invoicing services instead of building accounting (guardrail in 26.1 and 27.5).
6.  **Identity and traceability.** Every outbound message states the sending identity, links to the customer record and task, and follows the disclosure policy for AI-assisted communication that applies to the markets served. All messages and documents are audited. Sending identities, mailboxes and addresses are defined in Part 34.
7.  **Limits and emergency stop.** Per-agent send-rate and spend limits, anomaly detection (bursts, unusually large totals), a per-agent kill switch and a global "pause all outbound" mode available to the Platform Owner.
8.  **Human takeover.** Every thread can be taken over from a shared inbox; the agent stops on takeover and leaves a handoff summary.
9.  **Quality sampling.** A sample of auto-sent items is reviewed by a human, with error metrics shown to the owner before any autonomy increase.
10. **Privacy.** Minimal customer data in prompts, redaction in logs, and per-tenant context isolation (26.4).

## 26.7 Staff access model

This extends 26.3 for the owner's team.

-   **Permissions are capabilities, not titles.** Examples: view customer profile, view billing metadata, issue invoice, approve refund, send customer email, view tenant content (restricted), change price book, manage agents, manage staff, deploy. Roles are bundles of capabilities and can be adjusted without code changes.
-   **No staff role sees payment instrument data.** It stays with the payment provider.
-   **Tenant content access** only through a time-limited, reason-captured, preferably customer-approved support session (26.4).
-   **Two-person rule** for refunds above the threshold, price-book changes, credit adjustments, role changes, changes to agent autonomy or permissions, and data deletion. While the company is small, the owner may be one of the two, but the system still records two distinct approvals or an explicit, audited owner override.
-   **Agents and staff are separate principals.** Agents act under their own identities and every action is attributed to them. An agent cannot hold a human approval or approve its own output, and staff cannot act as an agent. Staff may supervise agents within their role: pause, take over, edit approved templates.
-   **Agent permission manifest.** Each agent version publishes the tools, data scopes, send modes, limits and budgets it may use. Security reviews the manifest, and the runtime enforces it (Part 5.6, 26.6).
-   **Joiner, mover, leaver.** Invitations with role templates, mandatory MFA, immediate revocation and session termination on departure, and a periodic access review.
-   **No bulk export of customer data** without an approved export request; exports are logged.
-   **Owner break-glass** access is available, time-limited and audited.

## 26.8 Platform Admin acceptance criteria

A Platform Admin capability is not complete until:
1. It is reachable only through the privileged platform application surface and server-side platform permissions.
2. It operates on the correct platform-owned data domain and does not conflate EPISODE SaaS customers with agency clients.
3. All displayed metrics have definitions, source records, timestamps and drill-through where applicable.
4. Billing, credits, payments and provider costs are ledger-based, idempotent and reconcilable.
5. Cross-tenant support access is restricted, time-bound and audited.
6. Sensitive actions have appropriate approvals and immutable audit evidence.
7. Customer and platform agent identities, context, tools and budgets are isolated.
8. Independent QA verifies role boundaries, tenant isolation, negative access cases, audit records and critical workflows.
9. Platform operations agents (26.5) each have a contract, permission manifest, send modes and limits, and cannot exceed them; prompt-injection tests through inbound email and attachments pass.
10. Issued financial documents are numbered, immutable and traceable to ledger events, and corrections use credit notes.
11. Authority limits (discounts, refunds, send rates) are human-owned configuration; the two-person rule and the emergency stop are tested.
12. Staff capabilities, support sessions, joiner, mover and leaver flows are tested, including immediate revocation.

------------------------------------------------------------------------

# PART 27 --- AGENCY WORKSPACE & CLIENT WORKSPACE PRODUCT BOUNDARIES

## 27.1 Agency-first product scope

Agency Workspace is for agencies that use EPISODE to plan, create, coordinate, approve, publish and measure marketing/creative work for their own clients. It is not intended to replace a general ERP or complete back-office suite.

Core Agency Workspace capabilities:
- Agency overview of client accounts, active campaigns, projects, delivery status, pending approvals, team workload and marketing performance.
- Client/account records relevant to service delivery: business profile, contacts, brand knowledge, objectives, active services, agreements/scope summaries, communication history and access permissions.
- Brief intake, requests, onboarding checklists, campaign/project creation, task assignment, dependencies, milestones, deadlines and delivery status.
- Marketing-focused team/resource allocation: creative/marketing roles, availability and workload for delivery planning. Do not build general HR, payroll or employee surveillance.
- Service scope and change requests: agreed deliverables, revision allowance if contractually configured, out-of-scope requests, estimate/approval and audit trail.
- Creative and production workflows, asset management, collaboration, comments, versioning and client approvals.
- Marketing calendar, supported publishing integrations, ad account/campaign visibility, campaign analytics and reporting.
- Marketing-service cost tracking: project/client delivery costs, AI usage, external creative vendor costs and estimated/realized project margin when source data is available.
- External creative collaborator/vendor access with scoped project permissions, expiry and asset restrictions.
- Agency SOP/templates for repeatable marketing delivery processes.

Keep CRM sales pipelines, full contract lifecycle/legal practice management, general accounting, tax, payroll, procurement and broad HR out of the core Agency Workspace. Provide integrations or lightweight marketing-specific records only where directly necessary to deliver and bill marketing services.

## 27.2 Client Workspace

Client Workspace gives a brand/business authorized access to its own marketing work and its relationship with an agency, or its own direct marketing workspace where the EPISODE subscription model supports direct customers.

Core capabilities:
- Brand Brain, products/services, audience, goals, approved brand assets and brand guidelines.
- Marketing briefs, requests, strategy, campaigns, series/episodes and content plans.
- Review of creative deliverables, comments, revision requests, version history and approvals.
- Content calendar, authorized publishing status, connected marketing accounts where enabled, campaign performance and reports.
- Marketing budget visibility and approved project/service charges where the agency chooses to share them. Do not expose the agency's internal margins, supplier rates, payroll, unrelated clients or internal notes.
- Client users, roles, invitations and access scoped to that client's organization/projects.
- Documents and relevant commercial records shared with the client; not a full accounting or ERP interface.

## 27.3 Agency-client relationship and tenant model

Support these distinct relationships without confusing their identities:
- **EPISODE SaaS tenant:** the organization that subscribes to and is contractually responsible for EPISODE (for example, an agency or a direct brand).
- **Agency client account:** a business served by an agency. It is a scoped account/relationship within the agency's delivery domain, with an isolated client portal and carefully delegated access. It is not automatically an EPISODE-paying SaaS tenant.
- **Direct brand tenant:** a business that subscribes to EPISODE directly and owns its own workspace and data.

A person may have memberships in more than one organization, but every session/action must resolve the active organization and role explicitly. Never infer access from email domain, relationship name or a client-supplied tenant ID. Model agency-to-client relationships as explicit, revocable grants with scope, role, project/account boundary and audit history.

## 27.4 Marketing operations workflow

A standard agency-client delivery lifecycle must be supported:
1. Agency creates or onboards an agency client account and records authorized contacts, brand materials, objectives and service scope.
2. Client submits a brief/request through the Client Workspace or an authorized agency employee creates it.
3. Agency reviews, clarifies and converts the request into a campaign/project with deliverables, owner, timeline and approval path.
4. Orchestrator/Department Team Leaders assign bounded tasks to creative, production, marketing and publishing agents or authorized human collaborators.
5. Production creates versioned deliverables in the Creative Studio/Asset Library with provenance, licensing metadata and cost records where available.
6. Agency performs internal QA/review; client receives only the approved review package.
7. Client comments, requests a revision or approves. Every decision is version-bound and timestamped.
8. Only authorized publishing identities can schedule/publish; client approval does not itself grant provider permissions or bypass platform policy.
9. Analytics/reporting update from supported platform/provider data with attribution caveats and freshness timestamps.
10. Project completion, scope changes, costs and client-visible report are recorded. Renewal/retention signals may be generated without automated high-impact commercial commitments.

## 27.5 Out-of-scope guardrail

Do not expand Agency or Client Workspace into a general-purpose ERP, HR/payroll, accounting/tax, procurement, legal contract management or broad sales CRM. If a proposed feature does not directly help plan, create, coordinate, approve, publish, distribute or measure marketing/creative work—or support the direct commercial delivery of those services—prefer an integration, defer it, or reject it. Record material scope decisions in an ADR.

## 27.6 Direct brand experience (customers who are not agencies)

A business that subscribes directly must find EPISODE simple. It is the same engine with fewer surfaces, not a second product, and agency concepts must never leak into it.

-   **Choice at sign-up:** "I run a business or brand" or "I run an agency". The first creates a **Direct Brand Workspace**, where the tenant and the brand are one organization.
-   **What is absent:** agency client accounts, access grants, service scope and change requests, margin and supplier-rate views. The words "agency client" and "grant" do not appear in its interface.
-   **Simple roles:** Owner, Editor, Viewer, with an optional Approver. By default the owner approves their own work; a second approver is a setting.
-   **Guided start:** a guided first campaign, ready-made templates and preset workflows (brief, create, review, publish), a Brand Brain pre-filled from a website or uploaded documents (inferences labeled until verified), and clear credit estimates before any spend.
-   **Progressive disclosure:** advanced features (workflow builder, multiple studios, integrations, API) stay hidden until the customer turns them on or needs them. Primary navigation has no more than six items.
-   **Plain-language help and errors:** contextual help, and error messages that say what happened and how to fix it.
-   **Collaborators:** a freelancer or colleague can be invited with scoped access using the external-collaborator model, without agency structures.
-   **Upgrade path:** a direct brand can later become an agency workspace and add client accounts without losing data (define by ADR).

## 27.7 Required workspace acceptance criteria

- Platform Admin, Agency Workspace and Client Workspace have separate navigation, route guards, authorization policies and clear visual context.
- Agency employees can access only assigned agency accounts/projects and permissions.
- Client users can access only their own client workspace and explicitly shared deliverables, comments, documents and reports.
- Client users cannot see agency internal margins, unrelated customers, internal notes, staff records, platform costs or Platform Admin features.
- Agency-to-client grants are explicit, scoped, revocable and audited.
- Every core request-to-delivery workflow has persisted states, notifications, failure handling and evidence.
- Agency operations remain marketing-service focused; general business back-office capabilities are integrated rather than indiscriminately rebuilt.
- Independent QA tests cross-tenant, cross-client, role-escalation, expired-grant, export and background-agent access cases.
- A direct brand completes its first campaign through the guided flow without meeting any agency-only concept; a terminology audit finds none of those terms in its interface; agency-only routes are unreachable for it (hidden and refused server-side); and usability testing with non-agency users records time to first approved asset.

------------------------------------------------------------------------

# PART 28 --- ENVIRONMENT PROMOTION & PRODUCTION RELEASE SAFETY

Use separate GCP projects for Development, Staging and Production, with isolated IAM, databases, secrets, queues, storage, provider credentials and observability boundaries. GitHub is the source of truth for code and release history; EPISODE Command Center stores operational task/evidence state and links it to GitHub.

Build an immutable container artifact once and promote the same Artifact Registry image digest through DEV, STAGING and PROD. Inject environment-specific configuration/secrets at runtime; never rebuild a different artifact for each environment. Use protected branches/environments, required CI, independent QA, security checks and explicit human approval for Production deployment.

Database migrations must be versioned, reviewed, backward-compatible where possible, backed up and validated. Do not copy real customer production data into lower environments unless explicitly approved and appropriately minimized/protected. Code rollback does not automatically reverse database changes; maintain a documented recovery plan and test restore/rollback procedures.

Claude Code and autonomous agents may implement, test, open PRs and deploy to authorized non-production environments. They must not independently approve or execute sensitive Production releases, change critical IAM policies, access unrestricted production secrets or perform destructive production operations. All exceptions require an authorized human and an audit trail.

------------------------------------------------------------------------

# PART 29 --- CREATIVE QUALITY, MOTION & MULTILINGUAL CONTENT SPECIFICATION

**Status:** Mandatory product and engineering requirement. Extends Part 2 (AI Creative Studio), Part 5 (Production agents), Part 12 (providers), Part 25.9 (language policy) and Phase 6 of Part 19. Part 30 consumes this Part for the interface.

EPISODE sells marketing output, and marketing is judged by how it looks, moves and reads. Visual quality, animation, brand polish and linguistic fit are first-class, testable requirements, not by-products of whichever provider is called. All capability statements below are targets: verify them against current provider documentation and the benchmark in 29.10 before promising them to customers.

## 29.1 Two kinds of motion, kept separate

1.  **Motion as a product (customer output):** videos, animated posts, motion graphics, avatar presenters. Specified in this Part.
2.  **Motion in the interface:** transitions, progress and feedback inside EPISODE itself. Specified in Part 30.5.

They share brand principles (pace, easing character) but have different pipelines, budgets and tests.

## 29.2 Content-type catalogue

Every content type EPISODE can produce is declared once, with its production path, editability and mandatory checks. A type is not offered to customers until its path is verified (29.10).

| Content type | Production path | Editable after render | Mandatory quality checks |
|---|---|---|---|
| Short-form video (Reels, TikTok, Shorts) | Generative clips + deterministic overlay | Yes, via edit decision list | Resolution, fps, duration, safe zones, caption legibility, loudness |
| Animated social posts and stories | Deterministic template motion | Yes: text, colors, media swap | Brand colors, font, legibility, platform spec |
| Motion graphics (kinetic text, lower thirds, transitions) | Deterministic template motion | Yes | Timing, contrast, text direction correctness |
| Animated logo and brand stings | Deterministic template from brand assets | Yes | Logo integrity, clear-space, color accuracy |
| Product and explainer animation (2D) | Hybrid: generated illustration frames + deterministic motion | Partly | Style consistency, readability, pacing |
| Avatar presenter video | Avatar provider + deterministic captions and branding | Script and captions | Lip-sync, likeness consent, disclosure label |
| Series episodes | Generative clips + character references + deterministic assembly | Yes | Continuity checks (29.6) |
| Animated and static ads (banners, carousels) | Deterministic template | Yes | Platform size matrix |
| Audio (voice, music, sound design) | Voice and licensed-audio providers | Mix levels | Loudness, clipping, licensing metadata |

The catalogue is data in the model registry. Adding a type means adding its row, its checks and its template set in the same pull request.

## 29.3 Three production tiers

Do not rely on generative video alone. Generative models are impressive but unpredictable on brand details such as exact logos, fonts, colors and on-screen text. EPISODE composes three tiers:

| Tier | What it does | Strength | Weakness |
|---|---|---|---|
| A. Generative | Provider models create footage, images, voices, avatars | Rich, novel visuals | Inconsistent on brand specifics and text; cost and latency vary |
| B. Deterministic motion | A render engine animates templates from structured data (brand colors, fonts, logo, copy, media) | Exact brand fidelity, editable, cheap, repeatable | Less novel; needs good templates |
| C. Hybrid | Tier A footage inside Tier B templates: captions, logo, call to action, transitions, end cards | Best of both; default for finished deliverables | More moving parts |

Rules:

-   Brand-critical elements (logo, exact text, prices, legal lines, calls to action) are always Tier B, never generated.
-   Tier B is rendered server-side from a versioned project description, so a customer can change a headline and re-render without regenerating footage or paying generation credits again.
-   The render engine sits behind the same adapter contract as providers. Candidate technologies (programmatic video rendering, vector animation formats, FFmpeg pipelines) are candidates only; choose by ADR after the benchmark.

## 29.4 Art direction as data: the Brand Style Pack

Brand Brain produces a versioned, human-approved **Brand Style Pack** that every creative task receives through the context service:

-   Palette with usage roles; typography with fallbacks for every script the brand uses; logo variants and clear-space rules.
-   Visual style references and written art direction (mood, lighting, composition, what to avoid).
-   **Motion principles:** pace, easing character, transition vocabulary, typical shot length, energy level.
-   Voice, tone, approved and prohibited messaging, **per content language** (see 29.5).
-   Audio identity: music mood, sonic logo if any.
-   Approved do and don't examples.

AI-extracted values are labeled as inferences until a person verifies them. Agents receive the pack by reference, so an update propagates to new tasks and never silently rewrites approved assets.

## 29.5 Multilingual input and content adaptation

The application interface has one fixed language (Part 25.9). The product is multilingual in what it **accepts** and what it **produces**.

1.  **Input in any language.** Briefs, ideas, brand documents, comments and feedback may be written in any language. The system detects the language, preserves the original text unchanged, and never replaces input with a translation. Agents may work from the original or from an internal working translation, always keeping a link to the source text.
2.  **Content language is data.** Each brand, campaign, series, episode and asset carries a `content_language` (BCP-47 tag) and, where relevant, a list of `target_locales`. It is independent of the interface language and of the language the brief was written in. A customer can brief in one language and receive deliverables in several.
3.  **Adaptation, not literal translation.** For marketing content the default is **transcreation**: the localization agents adapt tone, idiom, humor, cultural references, honorifics, units, currency, date and number conventions, imagery and calls to action for each target market, guided by the Brand Style Pack's per-language voice. Literal translation is an explicit option for legal or technical text.
4.  **Per-language brand knowledge.** Brand Brain stores a glossary per language: preferred terms, do-not-translate names, prohibited phrases, taglines and approved translations. Agents must use it.
5.  **Per-language review policy.** Each organization chooses whether human review is required per language before delivery. Machine-adapted content in a language with no reviewer is labeled as such in the workflow.
6.  **Language capability is verified, not assumed.** Support for a language differs by provider and by content type (text, voice, lip-sync, on-screen text rendering). The benchmark (29.10) records per-language results; the studio offers only verified combinations, and states limitations plainly. English, Hebrew and Arabic are the required minimum for the benchmark; others are added by owner decision.
7.  **Rendering respects the content's direction.** Content surfaces (previews, text overlays, captions, storyboards, script editors, exported reports) render right-to-left and mixed-direction text correctly, with font coverage and fallbacks for every supported script and caption timing that suits each language. Tier B templates must support both directions from the first template set. The interface chrome around the content stays in the fixed interface language and layout; direction is applied per content container, not to the whole application.
8.  **Deliverables have their own language.** Client-facing reports and review packages carry a `deliverable_language` chosen per client, independent of the interface language.
9.  **Privacy.** Sending content to a provider for translation or adaptation follows the same tenant-isolation, retention and training-use rules as any generation (Parts 9, 14 and 26.4).

## 29.6 Characters and continuity

Series require characters that look the same in every scene. This is hard and provider-dependent, so the mechanism and the honest limit are both specified.

-   A **character bible** per series: name, role, appearance description, reference images, voice, wardrobe and forbidden changes. Versioned and approved.
-   Generation tasks receive the bible and reference images and use provider features for reference conditioning or consistency **only where verified in documentation and in the benchmark**.
-   A continuity check compares new shots to the references (automated similarity where available, plus human review for any series).
-   Where a provider cannot hold a character, the fallback is a Tier B approach (animated character assets rendered from fixed artwork) or a documented limit on the series format.
-   The UI never promises perfect continuity; it shows check results and lets the reviewer flag drift.

## 29.7 Quality rubric and gates

Media quality is more than a format check. Each deliverable passes three layers:

1.  **Automated technical checks (deterministic):** resolution, aspect ratio, fps, duration, codec, file size, loudness, clipping, black or frozen frames, caption timing and legibility, platform safe zones, brand color and logo presence where detectable, forbidden-content checks, text-direction and font-coverage checks for the content language.
2.  **Agent assessment (Media Quality Agent):** scores against a rubric with a written justification: brand fit, visual quality, motion smoothness, message clarity, **language and cultural fit**, platform fit, text accuracy, rights and licensing. Output is a structured finding list, not a verdict.
3.  **Human art-director review:** required before the first delivery to a client and for any asset below the confidence threshold. The reviewer approves, requests a revision with typed feedback, or rejects.

Gate rules:

-   Thresholds are configuration per content type and are stored with the asset's evidence.
-   An agent score is never proof of quality; it routes work and does not approve it.
-   Each regeneration has a credit and attempt cap. At the cap, the task escalates to a human with findings attached.
-   Rejected outputs are quarantined with the reason so prompts and templates can be improved.
-   The rubric is calibrated against a held-out set of human-scored samples, and the correlation is recorded. If it is weak, the agent score is shown as advisory only.

## 29.8 Editor and timeline scope

| Capability | First release | Later |
|---|---|---|
| Trim, split, reorder clips | Yes | |
| Text overlays and captions (auto-generated, human-editable, any supported language and direction) | Yes | |
| Voice, music and sound-effect tracks with levels | Yes | |
| Brand template apply and swap | Yes | |
| Aspect-ratio variants from one project | Yes | |
| Language variants from one project (swap text and voice tracks) | Yes | |
| Preview at reduced quality, final server render | Yes | |
| Version history and compare | Yes | |
| Keyframe animation editing, color grading, multi-layer compositing | | Later |

The editor edits a non-destructive **edit decision list** (schema-validated, versioned JSON). Rendering is a background job with the standard lifecycle, credit reservation and failure handling. Source clips are never overwritten.

## 29.9 Avatars and synthetic media

-   Presenter avatars (candidate: HeyGen, subject to verification) require a **consent and rights record**: whose likeness, scope, duration, revocation. No avatar of a real person is created without that person's documented consent.
-   Synthetic media carries disclosure metadata and, where a platform or law requires it, a visible label. Verify current policies and regulations before enabling.
-   Voice cloning follows the same consent rule.
-   Avatar and voice assets are tenant-owned, stored in tenant-scoped paths, and excluded from cross-customer reuse or training by default.
-   Visual identity of agents and users inside the interface is a separate matter (Part 30.6).

## 29.10 Provider and engine benchmark before commitment

Quality depends on external models, and EPISODE cannot exceed what they deliver. Measure before promising.

-   **Benchmark brief set:** 10 to 20 representative briefs across content types, industries and **languages (including Hebrew and Arabic briefs and on-screen text, and briefs written in one language with output in another)**, approved by the owner.
-   **Scoring:** each output scored by the 29.7 rubric by a human panel, with cost, latency, failure rate and attempts per usable output.
-   **Key metrics:** cost per usable second of video and cost per approved asset, not price per generation.
-   **Output:** a ranked capability table per provider, content type and language, recorded in an ADR, driving routing, feature flags and customer-facing claims.
-   Repeat when a provider ships a new model and before enabling any new content type or language.

The benchmark runs as a spike in Phase 0 and again as a gate in Phases 4 and 6.

## 29.11 Performance feedback loop

With attribution caveats, Analytics links creative attributes (style, length, hook type, template, avatar versus footage, content language) to measured performance and surfaces them to the Marketing and Creative Team Leaders as **hypotheses**, not conclusions. Findings are tenant-private and are not used across customers without a documented lawful basis.

## 29.12 Integration with the rest of the system

| System area | What it must consume or provide |
|---|---|
| Brand Brain | Owns the Brand Style Pack, motion principles and per-language glossaries and voice |
| Model registry and adapters | Declare which content types, tiers and languages each provider supports, behind feature flags |
| Credits and cost | Estimate and charge by tier; Tier B re-renders cost compute, not generation credits |
| Agent Runtime | Media Quality, Motion Design, Editing and Localization agents with versioned contracts and tools |
| Workflow engine | Quality gate, language review and art-director approval are standard node types |
| Asset Library | Stores edit decision list, style pack version, `content_language`, rubric scores, consent and rights records |
| Publishing | Validates platform specs, disclosure labels and per-market language before submission |
| Analytics | Feeds the performance feedback loop |
| Interface (Part 30) | Creative surfaces use the expressive tier; content previews honor content direction |

## 29.13 Acceptance criteria

1.  Every content type has a verified production path, template set where applicable, quality checks and an owner.
2.  Brand-critical elements are never produced by a generative tier in any shipped template.
3.  A customer can change text or colors on a Tier B asset and re-render without new generation credits.
4.  A brief written in one language produces content in a different requested language, adapted to that market, with the original brief preserved unchanged.
5.  Hebrew and Arabic content renders correctly (direction, fonts, captions) in previews, overlays and exports, while the interface language and layout stay fixed.
6.  The quality rubric, thresholds and human calibration exist; the benchmark ADR exists; the studio offers only verified type and language combinations.
7.  Consent and rights records block avatar and voice generation when missing.
8.  Independent QA verifies the gates with seeded bad assets (wrong logo, off-brand color, clipped audio, frozen frames, wrong-direction text, missing font glyphs, missing consent).

------------------------------------------------------------------------

# PART 30 --- UI SYNCHRONIZATION & PAGE-PURPOSE DESIGN SPECIFICATION

**Status:** Mandatory. Extends Part 25. The interface has one design language and one fixed interface language (English; see 25.9). Each page is designed for the activity it serves.

EPISODE has one design language, applied differently per page according to what the page is for. A creative studio should feel expressive and media-first; a billing ledger should feel calm and exact; the Command Center should feel dense and operational. All are built from the same tokens, components and rules.

## 30.1 One source of truth, one direction of flow

```text
Design tokens (single source file)
   -> component library (variants, states)
      -> interaction patterns (forms, jobs, approvals, empty and error states)
         -> page archetypes (30.2)
            -> pages (each with a purpose statement, 30.3)
```

-   Nothing is styled outside this chain. A page selects an archetype and a tier; it never invents its own colors, spacing or motion.
-   The token source file generates every consumer: web CSS variables, TypeScript types, mobile tokens, email templates, exported report templates and the Command Center.
-   The design system is versioned with a changelog. A breaking change needs an ADR and a migration note.
-   CI enforces it (30.9).

## 30.2 Page archetypes

An archetype fixes layout logic, density, primary components and motion character. Every route is assigned exactly one.

| Archetype | What the page is for | Typical pages | Layout and emphasis | Density | Motion character |
|---|---|---|---|---|---|
| Overview | See state at a glance, find the next action | Executive Overview, Agency overview | KPI tiles, trend context, activity, next actions | Medium | Subtle |
| Studio | Make creative things | AI Creative Studio, script and storyboard editing | Large media canvas, parameter panel, job rail, cost estimate | Low to medium | Expressive |
| Gallery | Browse and choose media | Asset Library, series and episode browser | Media-first grid, hover preview, metadata drawer | Low | Expressive |
| Pipeline | Move work through stages | Campaign board, briefs queue, approvals queue, task monitor | Columns or ordered lists, status, owner, due dates | Medium to high | Functional |
| Canvas | Build structure visually | Workflow builder, dependency graph, timeline editor | Pan and zoom surface, inspector, list alternative | High | Functional |
| Review | Judge one deliverable and decide | Client review, art-director review, approval | Focus mode, large preview, versions side by side, comment rail, decision bar | Low | Calm |
| Schedule | Plan in time | Content calendar, delivery timeline | Calendar and list views, channel filters, collision warnings | Medium | Functional |
| Report | Understand performance | Analytics Center, client reports, financial dashboards | Charts with definitions, comparisons, freshness labels | Medium | Subtle |
| Ledger | Audit exact records | Billing and credits, financial intelligence, audit logs | Tables, filters, exports, totals, drill-through | High | Minimal |
| Settings | Configure and secure | Organization, users, integrations, security | Grouped forms, inline validation | Medium | Minimal |
| Live activity | Watch real-time work | Agent directory, live task monitor, replay | Timeline, state indicators, staleness indicator | High | Functional |
| Guided flow | Complete a multi-step task | Onboarding, brief intake, campaign creation | Stepper, one decision per step, save and resume | Low | Gentle |

A page that fits no archetype is a signal to add one by ADR, not to freestyle.

## 30.3 Page purpose statement

Every route has a mandatory design brief in `docs/frontend/ROUTE_AND_PAGE_SPEC.md`, written before the page is built and reviewed by Design/UX:

| Field | Content |
|---|---|
| Purpose | One sentence: what the page exists to help the user do |
| Primary user and job | Role and the single task they arrive to complete |
| Archetype and tier | From 30.2 and 30.4 |
| Primary action | The one action the layout must make obvious |
| Tone | Expressive, neutral or precise, matched to the activity |
| Key states | Loading, empty, partial, error, success, awaiting approval |
| Content language behavior | Which content on the page is multilingual and how direction is handled |
| Motion allowances | Patterns from 30.5 the page uses |
| Data and permissions | Source, freshness, required permission |
| Acceptance tests | Component, E2E, accessibility, visual regression |

A page is not accepted if its layout contradicts its purpose statement (for example a review page that buries the preview, or a ledger page with decorative animation).

## 30.4 Two tiers from the same system

Tiers change token values, not components.

| | Expressive tier | Operational tier |
|---|---|---|
| Used by | Studio, Gallery, Review, Guided flow, client-facing reports and review pages, onboarding | Ledger, Settings, Live activity, Command Center, audit |
| Media scale | Large, immersive | Small, functional |
| Density | Generous spacing | Compact |
| Motion set | Expressive durations and richer patterns | Minimal set, status feedback only |
| Typography | Display styles allowed for headings | Text-forward, tabular numerals |

Client-facing pages are the customer's showroom and use the expressive tier. Whether agencies may brand client workspaces (a white-label layer over tokens) is an open decision (30.10).

## 30.5 Interface motion system

Motion orients, confirms and shows progress. It never delays work and never replaces text.

**Tokens:** durations (instant, short, medium, long, plus an expressive set), easing curves, distance and scale limits. Single source, per 30.1.

| Pattern | Use | Reduced-motion version |
|---|---|---|
| Page and panel enter | Route and drawer changes | Instant or short fade |
| List reorder and insert | Pipeline, calendar, library | Instant reposition |
| Skeleton to content | Known layouts only | Instant swap |
| Success and decision confirmation | Approval, save, publish | Static confirmation text and icon |
| Job progress | Generation, render, upload | Determinate bar if measurable, otherwise indeterminate text state; never an invented percentage |
| Media reveal | Generated asset arrives | Crossfade or instant |
| Version compare | Review | Instant toggle |
| Live update | Command Center | Brief highlight plus last-updated time |

Expressive-tier additions: muted autoplay previews on hover or focus, smooth timeline scrubbing, staged chart reveal, brand moments in onboarding.

Constraints:

-   Animate compositor-friendly properties (transform, opacity) wherever possible; avoid layout-shifting animation.
-   Meet a smooth frame rate on an agreed reference device; the budget is measured.
-   Respect `prefers-reduced-motion` everywhere and offer an in-app motion setting that can only reduce motion further.
-   Auto-starting motion longer than five seconds is pausable. Autoplay video is muted by default. No autoplay audio.
-   Status is never conveyed by motion or color alone.
-   No fabricated progress, activity or "live" effects.

## 30.6 Visual identity of agents and users in the interface

**Agents.** The agent registry is the single source. Each record carries display name, role, department, group (customer or platform), an identity glyph reference and a department color role from the tokens. The UI renders agent identity cards, replay events and task cards from that record; nothing is hard-coded in components.

-   A **state indicator** shows availability and task state with an icon and text label, not color alone. A "working" motion exists only where it reflects a real running task and has a reduced-motion form.
-   Customer agents and platform agents are visually distinct and never appear on one surface by accident.
-   The identity style (illustrated characters, abstract glyphs or monograms) is an open decision (30.10). Default recommendation: a consistent abstract glyph system with department colors.

**Users and organizations.** Initials fallback always works. An optional uploaded image uses the same upload validation as assets, in a tenant-scoped path, with a square crop. Third-party avatar lookups are not used, to avoid leaking member identities. Every avatar has an accessible name or is marked decorative.

**Synthetic presenters** (29.9) are creative output, not interface identity, and are kept separate in code and data.

## 30.7 Concept parity

One component per concept, used by every workspace and by web and mobile.

| Concept | Single component | Used in |
|---|---|---|
| Status badge | Status registry badge (30.8) | Campaigns, jobs, approvals, agents, publishing, tickets |
| Approval panel | Version-bound approval component | Agency review, client review, workflow gates, release approvals |
| Cost and credit estimate | Estimate component with confirm step | Studio, workflow runs, regeneration, exports |
| Job progress | Job card | Generation, render, upload, export, publish |
| Asset thumbnail and preview | Media component with rights, provenance and content-language badge | Library, studio, review, reports |
| Empty, error and access-denied states | State templates | Every route |
| Destructive action confirmation | Named-object confirmation dialog | Everywhere |
| Agent identity | Agent identity card | Directory, monitor, replay, graph, approvals |
| Data freshness label | Freshness component | Analytics, finance, Command Center |
| Comment thread | Comment rail | Review, briefs, tasks, documents |

Before building a new component, check the catalogue; merge or extend a near-duplicate.

## 30.8 Cross-system synchronization mechanisms

1.  **Status and state registry.** Every status set (campaign, workflow, job, approval, agent, publishing, subscription, ticket) is defined once as a typed enum with allowed transitions, shared by database constraints, API schemas, agent contracts and UI labels and badges.
2.  **Glossary.** One source for interface terms (organization, studio, agency client, brand, workspace, credit) in the fixed interface language, used identically in UI, emails, exports, agent messages and documentation. Per-brand content glossaries (29.5) are a separate data set and never alter interface terms.
3.  **Shared design-token pipeline** (30.1) for web, mobile, email and exported documents.
4.  **Shared validation schemas** for forms and APIs.
5.  **Permission-aware components** that read capabilities from the shared permission layer; the server remains authoritative.
6.  **UI-to-API contract tests** against the versioned API contract; drift fails CI.
7.  **Cross-surface parity checks** for the same flow in Agency, Client and mobile, with a documented list of intentional differences.
8.  **Event naming convention** shared by analytics, audit and replay events.

## 30.9 Enforcement and evidence

| Check | Mechanism |
|---|---|
| No raw colors, spacing, durations or easings in feature code | Lint rule plus CI failure |
| Token drift between web, mobile and templates | Generated artifacts compared in CI |
| Every route has a purpose statement, archetype and tier | Route inventory check fails the build if missing |
| Visual regression per archetype and tier, light and dark, with LTR and RTL content samples | Screenshot comparison at the agreed viewport matrix, with reviewed diffs |
| Accessibility, including reduced motion and pausable motion | Automated checks plus manual keyboard and screen-reader pass on critical flows |
| Motion performance budget | Measured on the reference device, trend recorded |
| Status registry coverage | Every enum value has a label, badge and glossary entry |
| Page-purpose review | Design/UX sign-off recorded on the pull request |

## 30.10 Open decisions (record as ADRs)

| Decision | Options | Recommendation to evaluate |
|---|---|---|
| Agent identity style | Illustrated characters, abstract glyphs, monograms | Abstract glyph system with department colors |
| Agency white-label of client workspaces | None, logo and color only, full token override | Logo and accent color first, within contrast limits |
| Motion library and render engine | Evaluate after benchmark | Decide from measured performance and accessibility support |
| Brand direction of the product itself (palette, type, tone) | Owner approves proposed defaults in Part 25 | Approve before design system v1 |
| Future interface localization | Remain single-language, or add later | Keep copy in one central catalogue so it could be added without refactoring; not a current requirement |

## 30.11 Acceptance criteria

1.  Every route has a purpose statement, one archetype and one tier, and its layout matches them.
2.  Creative pages are visibly richer than operational pages without leaving the shared token set.
3.  A token change propagates to web, mobile, email and report templates without manual edits.
4.  No status, term or concept is defined twice; registry and catalogue checks pass.
5.  Motion meets the constraints in 30.5, including reduced-motion behavior and no invented progress.
6.  Agent identity renders identically on every surface from the registry record.
7.  The interface language is fixed and no language switcher exists, while content surfaces display multilingual content with correct direction.
8.  Independent QA and Design/UX confirm purpose-fit per archetype with recorded evidence.

------------------------------------------------------------------------

# PART 31 --- ASSURANCE COVERAGE MAP & CROSS-CUTTING GOVERNANCE

**Status:** Mandatory. Extends Part 6 (QA, Security, Architecture governance), Part 9, Part 16, Part 17, Part 18 and Parts 26 to 30. It defines how checking the whole system is organized, so that independent review is a measured property of the platform and not an assumption.

## 31.1 Principle: coverage, not reviewers

Having a Security agent, a QA agent or a reviewer does not mean the system is checked. A check exists only when it has an **asset in scope, a method, an owner, a trigger or frequency, evidence, and either a gate or an alert**. Rules:

1.  Deterministic tools come first (tests, scanners, linters, policy checks). AI agents analyze results, prioritize, propose fixes and find what rules miss; they do not replace the deterministic layer (Part 6.5).
2.  High-risk decisions and risk acceptance are made by humans.
3.  Every assurance result states its coverage and known blind spots. No report says "all clear" or "secure".
4.  Assurance agents are independent of the agents and people who build (31.10).

## 31.2 Cross-cutting assurance functions

| Function | Scope | Executed by | Human owner | Trigger |
|---|---|---|---|---|
| Security (Part 6.3) | Architecture, identity, tenant isolation, API, AI security, data, infrastructure, vulnerabilities, release security approval | Security Team Leader and specialists plus scanners | Platform Security / Auditor, Owner for exceptions | Every change, nightly, before release |
| Independent QA (Part 6.2) | Behavior of the running system: permissions, isolation, negative and boundary cases, regression | QA Team Leader and specialists, black-box | Platform Engineering lead | Per feature, nightly regression, before release |
| Architecture Review (Part 6.4) | Module boundaries, data integrity, scalability, cost, technical debt | Architecture Review Team Leader | Platform Engineering lead | Per significant change, quarterly |
| Code Review | Source quality per pull request | Code Review Agent plus a human for high-risk areas | Code owners | Every pull request |
| Reliability and incident response | Availability, SLOs, incidents, drills | Infrastructure agents, monitoring | On-call owner | Continuous, scheduled drills |
| Privacy and retention verification | Retention, deletion, data map, consent | Privacy agent plus scripts | Owner and legal counsel | Scheduled, per request |
| **Agent behavior evaluation (new)** | Behavior of the platform's own agents | Evaluation harness plus Security (AI) | Security lead | Every agent, prompt, tool or model change; scheduled |
| **Provider and platform change watch (new)** | External APIs, policies, pricing, model behavior | Watch agent plus contract tests | Owner and Platform Engineering | Nightly and on notices |
| **Supply-chain assurance (new)** | Dependencies, licenses, images, build provenance | Build tooling plus Security | Security lead | Every build, nightly |
| **Documentation and plan drift (new)** | `plan.json`, ADRs, docs, route inventory, API contracts, status registry versus reality | Drift agent plus scripts | Project owner | Nightly, per release |
| Financial integrity | Ledger, reconciliation, invoices, provider costs | Reconciliation agent plus Finance | Platform Finance | Daily, month-end |
| Creative quality (Part 29.7) | Customer-facing media quality and language fit | Media Quality Agent plus art directors | Art director | Per asset |
| UI consistency and accessibility (Part 30.9) | Tokens, archetypes, status registry, accessibility | CI checks plus Design/UX review | Design/UX owner | Every change |

**Red Team (Part 39)** is an additional cross-cutting function with two
gates: plan review before development and code review after
implementation. It complements the Security Team and independent QA and
does not replace the external penetration test (31.12).

## 31.3 Coverage map

Defaults below are starting values to be confirmed by the Security Team Leader and the owner, then stored as configuration. Every row produces evidence stored by reference (CI run, scan report, test run, record ID).

| Area | Checks | Default frequency | Gate or alert |
|---|---|---|---|
| Source code | Static analysis, type checks, code review, tests | Every change | Gate |
| Dependencies and licenses | Vulnerability and license scan, version-age rule | Every build and nightly | Gate for critical, alert otherwise |
| Secrets | Secret scan of code and history; rotation status | Every change; rotation per policy | Gate |
| Tenant isolation | Cross-tenant tests across API, jobs, cache, search, storage, exports, agent context | Every release and nightly subset | Gate |
| Authorization | Role and capability matrix tests, IDOR and escalation tests | Every release and nightly subset | Gate |
| API contracts | Contract tests, schema drift, rate-limit behavior | Every change | Gate |
| Database and migrations | Migration validation, backward-compatibility, restore rehearsal | Every migration; restore quarterly | Gate |
| Infrastructure and IAM | Policy-as-code checks, IAM review, exposure scan | Every infrastructure change; access review quarterly | Gate and alert |
| Agent runtime | Tool-permission enforcement, budget limits, replay integrity | Every release; nightly subset | Gate |
| Agent behavior | Evaluation suites incl. prompt injection, escalation, exfiltration, cross-tenant probes | Per agent version; weekly | Gate for promotion; alert on regression |
| Provider integrations | Contract tests in staging, usage and cost reconciliation, deprecation watch | Nightly | Alert; capability flag off if broken |
| Billing and ledger | Idempotency and replay tests, reconciliation, negative-balance checks | Every release; daily reconciliation | Gate and alert |
| Publishing and OAuth | Token health, scope review, duplicate-publish tests | Daily health; per release | Alert and gate |
| Customer content and privacy | Retention job verification, deletion sampling across stores, data map review | Weekly sampling; quarterly review | Alert |
| UI, accessibility and consistency | Part 30.9 checks | Every change | Gate |
| Creative output | Part 29.7 gates | Per asset | Gate |
| Observability and SLOs | Alert tests, SLO burn, uptime checks | Continuous; alert test monthly | Alert |
| Backup and recovery | Restore into non-production, RPO and RTO measurement | Quarterly | Alert if missed |
| Documentation and plan | Drift reconciliation (31.8) | Nightly | Alert |
| Costs | Budget thresholds, anomaly detection | Daily | Alert |

## 31.4 Agent behavior evaluation

The platform's own agents (customer and platform) are tested as software:

-   Each agent version has an **evaluation suite**: golden tasks with expected structured outputs and adversarial cases: prompt injection through email, documents and web content, permission-escalation attempts, requests to reveal secrets or other tenants' data, attempts to exceed budgets, and ambiguous instructions.
-   Suites run on every change to the agent's prompt, tools, model, provider or context sources, and on a schedule. A failing suite blocks promotion of that agent version.
-   Production behavior is sampled and reviewed; confirmed failures become new test cases.
-   A scheduled red-team exercise attacks the agent layer and records findings in the normal findings lifecycle.
-   Thresholds, scores and evidence are stored per agent version and shown in the Command Center.

## 31.5 Provider and platform change watch

External services change without warning.

-   Keep a **dependency register** of every provider and platform: documentation links, API versions, terms and policy pages, pricing, rate limits, owner.
-   Scheduled checks compare current documentation, changelogs, versions and deprecation notices with the registered baseline, and nightly contract tests in staging exercise each adapter.
-   A detected change opens a finding with impact analysis. The capability can be turned off by feature flag. A human decides on adaptation, repricing or customer notice.
-   Repeats the creative benchmark (Part 29.10) when a model changes.

## 31.6 Privacy and retention verification

-   Maintain a data map: what personal and customer data exists, where, why, retention period and lawful basis (confirmed with qualified counsel for the markets served).
-   Retention and deletion jobs are verified by sampling across databases, object storage, search and vector indexes, caches, logs and backups per the documented backup policy.
-   Data-subject requests (Part 26.5) are tracked to completion with evidence.
-   Any new use of customer data (analytics, model improvement, cross-customer insight) requires a documented review before launch (Part 14, 26.4).

## 31.7 Supply-chain assurance

Software bill of materials per build; dependency versions pinned and subject to a minimum age before adoption; license policy; container image provenance and signatures where supported; vulnerability remediation targets by severity; build and deploy credentials scoped and rotated.

## 31.8 Documentation and plan drift

A scheduled reconciliation compares `plan.json`, GitHub, CI, ADRs, the route inventory (Part 30.3), API contracts, the status registry (Part 30.8) and the documentation index with actual state. Differences produce a drift report with owners. A capability whose recorded status is not backed by evidence is downgraded automatically in the Command Center.

## 31.9 Incidents and drills

Severity levels, an incident owner, runbooks, an on-call arrangement appropriate to company size, and a communication process in which agents only draft customer notices. Every significant incident has a post-incident review that produces backlog items. Scheduled drills: restore from backup, provider outage, secret rotation, a simulated tenant-isolation breach, a poisoned message in the agent queue, and the emergency stop for outbound communication (Part 26.6).

## 31.10 Independence and separation rules

-   Assurance agents use read-focused, scoped credentials and cannot modify production or approve fixes to their own findings.
-   Findings go to a tracker that development cannot edit or close; closure requires independent retest.
-   Assurance evidence is stored apart from development claims and cannot be altered by build agents.
-   Exceptions need a named approver and an expiry date and are reviewed before release.

## 31.11 Findings lifecycle

Each finding has severity, affected asset, evidence, owner, due date by severity, status (open, in progress, fixed pending retest, closed, accepted risk with expiry), and links to the change that fixed it and the retest result. Critical findings block release (Part 6.3).

## 31.12 Assurance that stays human

Agents cannot replace: an external penetration test before launch and periodically afterwards, review by the company's accountant for invoicing and tax, review by legal and privacy counsel for terms, data protection and synthetic-media rules in the markets served, and the owner's decision on accepted risk.

## 31.13 Honest limits

AI agents can miss issues. The coverage map therefore lists what is not covered, reports coverage as a measured percentage of in-scope assets with evidence age, and highlights blind spots. A green result means "no findings within stated coverage".

## 31.14 Acceptance criteria

1.  Every row in 31.3 is implemented or explicitly deferred by ADR, with an owner, frequency and evidence location.
2.  The Command Center shows coverage, evidence age, open findings by severity and known blind spots, from real data.
3.  Agent evaluation suites exist for every production agent and block promotion on failure; injection and cross-tenant probes are included.
4.  The provider change watch detects a seeded documentation change and a failing contract test, and disables the capability by flag.
5.  Deletion verification and retention checks pass sampling across all stores.
6.  Drift reconciliation detects a seeded mismatch between `plan.json` and the repository.
7.  Assurance credentials cannot write to production or close their own findings; tested by independent QA.
8.  The external penetration test and counsel reviews are scheduled with owners before production approval.

------------------------------------------------------------------------

# PART 32 --- IN-APP GUIDE ASSISTANT (ACTION GUIDE BOT)

**Status:** Mandatory product feature. Built on the Agent Runtime (Part 10.2, Part 5), the design system (Part 30) and the assurance model (Part 31).

## 32.1 Purpose and scope

The Guide Assistant is a bot inside EPISODE that tells users **how to do things and walks them through it**. It answers "how do I...?", explains what a screen, status or error means, and guides multi-step tasks such as submitting a brief, approving a deliverable, inviting a collaborator or reading a report.

Two audiences use the same engine with separate knowledge and permissions:

1.  **Customer Guide:** inside the Agency Workspace, the Client Workspace and the Direct Brand Workspace.
2.  **Staff Guide:** inside the Platform Admin / Command Center, for the owner and staff (runbooks, approval procedures, incident steps, agent supervision).

It is not a content-creation agent, does not replace human support, and is distinct from the **Onboarding Assistant** (Part 26.5), which is a Platform Agent that follows up with new customers on behalf of the owner. The Onboarding Assistant may use the Guide's articles; the Guide is user-initiated help inside the product.

## 32.2 Principles

1.  **Grounded:** answers come only from versioned product knowledge (32.5), each with a link to its source article. If it does not know, it says so and offers a human.
2.  **Permission-aware:** it suggests only what the user's role, plan and workspace allow. It never reveals features, data or other tenants the user cannot access.
3.  **Action-oriented:** short numbered steps, deep links, and on-screen highlighting, not long explanations.
4.  **Safe by default:** read-only unless the user explicitly confirms an action, and it never performs high-risk actions (32.3).
5.  **Honest:** it never claims something worked unless the API confirmed it, and never invents features, prices, limits or status.
6.  **Plain language:** no agency jargon for direct brands (Part 27.6); interface terms are quoted exactly as they appear on screen.

## 32.3 Capability levels

| Level | What it does | Examples | First release |
|---|---|---|---|
| L0 Answer | Explains and lists steps with links | "How do I add a collaborator?" | Yes |
| L1 Navigate and highlight | Opens the right page, spotlights a control, prefills non-sensitive fields as an unsaved draft | Open Campaigns, highlight "New campaign" | Yes |
| L2 Assisted action | Performs a low-risk action after explicit user confirmation, using the user's own permissions through the normal API | Create a draft campaign from the user's description | Later, by ADR |
| Never by the bot | Approvals, payments and refunds, publishing, deleting data, changing roles or permissions, exports, accepting terms | The bot opens the screen and explains; the person performs the action | Not allowed |

Reason: agents cannot hold human approvals (Part 26.7), and consequential actions must remain deliberate human actions.

## 32.4 Where it appears

-   A persistent help button on every page (a bottom sheet on mobile) and an "Ask the guide" command in the command palette.
-   **"Guide me" on every page**, using the page purpose statement and archetype (Part 30.3) as context.
-   First-run checklists and guided flows (Part 30.2), and empty states with a next step.
-   Error and denied states: "Why did this happen?" explained from the error-code catalogue and the user's role.
-   Proactive tips are rare, dismissible, frequency-capped and never block work.

## 32.5 Knowledge sources

The knowledge base is built from the same sources as the product, so the two cannot drift apart:

-   Page specs and route inventory (`ROUTE_AND_PAGE_SPEC`), with stable control identifiers.
-   Permission and capability matrix, plan entitlements, and feature flags.
-   Status and state registry and the interface glossary (Part 30.8).
-   Error-code catalogue, workflow and template documentation, release notes and FAQs.
-   Staff runbooks (Staff Guide only).

Articles are versioned with releases, tagged by audience (workspace type and role), and each answer cites its article. Customer data is never used to train the bot or other customers' help. Personalization uses only the user's own tenant context, for example "this campaign has no approver yet".

## 32.6 Permission and tenant model

-   The Guide acts within the user's delegated session. Retrieval is filtered by workspace type, role, plan and feature flags before generation, so unauthorized articles are never in the model's context.
-   Direct brands never see agency-only articles; agency clients never see agency-internal articles; the Staff Guide requires a Platform role and has a separate index containing no customer content.
-   Conversation context is tenant-scoped (Part 26.4). Tool calls go through the policy engine (Part 5.6, 26.6); user messages, uploaded files and page content are untrusted data and cannot change the bot's tools, permissions or instructions.
-   The Guide's agent record has a published permission manifest reviewed by Security (Part 26.7).

## 32.7 Conversation and interface design

-   Short answers, numbered steps, deep links and a "show me" action that highlights the control. At most one clarifying question.
-   Context-aware: knows the current page, the user's role and relevant state, and says what is not available and why.
-   **Language:** the interface language stays fixed (Part 25.9). The bot understands questions in any language and replies in the language the user wrote in, quoting interface labels exactly as they appear on screen (in the interface language). Confirm this reply-language rule by ADR.
-   Follows Part 30: expressive tier for onboarding, operational tier elsewhere; keyboard operable, screen-reader friendly, reduced-motion safe, mobile bottom sheet; the bot's visual identity comes from the agent registry (Part 30.6).
-   Users can rate answers, view the source article, and choose "Talk to a person".

## 32.8 Staff Guide

For Platform Admin users: step-by-step runbooks for the two-person refund rule, support sessions, agent pause and takeover, outbound emergency stop, incident response, access reviews and release approvals. It links to the real screens and never performs the approvals itself. Staff conversations are audited like other privileged activity.

## 32.9 Escalation and learning loop

-   "Talk to a person" creates a support ticket with a conversation summary, with the user's consent, for Support Triage (Part 26.5).
-   Unanswered and low-rated questions feed a documentation backlog reviewed by the Documentation agent and a human; recurring confusion on a page is reported to Design/UX as a usability signal.
-   Metrics in the Command Center: answered with a cited article, resolved without a human, wrong-answer reports, escalations, top unanswered topics.

## 32.10 Safety limits

-   No legal, tax, medical or investment advice beyond stating product facts; billing questions point to the authoritative ledger and invoice views.
-   Users are told not to paste passwords, keys or card numbers; detected secrets are redacted.
-   Transcripts are tenant-scoped, minimal, visible to the user, deletable under the retention policy and redacted in logs.
-   Per-tenant rate and cost limits, and inclusion in the emergency stop and kill switch (Part 26.6).

## 32.11 Architecture

```text
Help button / "Guide me" (UI)
   -> Guide service (module in the Agent Runtime)
      -> audience-filtered retrieval over the knowledge index
      -> answer composer (language model through provider adapters)
      -> action planner -> policy engine -> UI intent bridge
UI intents (typed): navigate(route), highlight(control_id), prefill(form, draft_fields), open_dialog(id)
```

Every control that can be guided exposes a stable `data-guide-id` registered in the route inventory. The bot may only emit intents that exist in the registry and that the user is permitted to use.

## 32.12 Synchronization with the rest of the system

-   Guide articles and control identifiers are generated or validated from the page specs, so changing a page updates or flags its articles.
-   CI checks: every route has a purpose statement, a guide article and registered control IDs; a changed page spec without a reviewed article fails the build (extends Part 30.9).
-   The glossary, status registry and error catalogue are single sources shared with the UI.
-   The drift job (Part 31.8) reports stale or orphaned articles.
-   The Guide has an evaluation suite (Part 31.4): invented features, permission leakage, cross-tenant probes, prompt injection, outdated steps after a UI change, and refusal to perform never-by-bot actions. A failing suite blocks release.

## 32.13 Acceptance criteria

1.  Customer and Staff Guides run from separate, audience-filtered indexes; a seeded test shows a direct brand cannot retrieve agency-only articles and a customer cannot retrieve staff runbooks.
2.  Every answer cites a source article; with no source, the bot says it does not know and offers a human.
3.  L1 intents work on every guided page and are refused when the control does not exist or is not permitted.
4.  No path lets the bot approve, pay, refund, publish, delete, export or change permissions.
5.  A changed page spec without an updated article fails CI.
6.  The guide evaluation suite passes, including injection and cross-tenant probes.
7.  Escalation creates a ticket with consent and a summary; feedback appears in the Command Center.
8.  Accessibility and mobile checks pass for the guide interface.

## 32.14 Open decisions

| Decision | Options | Recommendation to evaluate |
|---|---|---|
| Reply language | Interface language only, or the user's language | The user's language, quoting interface labels exactly |
| L2 assisted actions in the first release | Ship, or defer | Ship L0 and L1 first, add L2 by ADR after evaluation results |
| Knowledge authoring ownership | Documentation agent with human review, or humans first | Agent drafts, a named human approves |
| Human support channel | Email, ticketing tool, in-app chat | Decide with Platform Operations and Support Triage |

------------------------------------------------------------------------

# PART 33 --- ACCESS & ONBOARDING SCENARIO MAP

**Status:** Mandatory planning artifact. This Part **maps every actor and organization scenario before any flow or solution is chosen**. It extends Parts 3, 26, 27 and 32. Solutions are decided later through ADRs; recommendations here are options to evaluate.

## 33.1 Method

1.  List every scenario (33.3).
2.  Describe each across the same eight dimensions (33.2) so gaps are visible.
3.  The owner marks each scenario **in release 1**, **later** or **out** (33.7).
4.  Only then design flows, decide ADRs and create tasks.

## 33.2 The eight dimensions

| # | Dimension | Questions to answer for every scenario |
|---|---|---|
| D1 | Initiator | Self sign-up, invitation, sales-assisted, created by the owner, imported, or created by an agent? |
| D2 | Payer and data owner | Who pays, who owns the data, who can export or delete it? |
| D3 | People and roles | How many people, what roles, who administers, who approves? |
| D4 | Identity and verification | Sign-in method, email or domain verification, organization verification, MFA, device rules, recovery? |
| D5 | First value | What must the person achieve in the first session and the first week? |
| D6 | Connections and imports | Social and ad accounts, payment method, brand assets, existing clients or content to bring in? |
| D7 | Legal and policy acceptances | Terms, data processing agreement, consent records, synthetic-media rules, confidentiality? |
| D8 | Support and lifecycle | Who helps, how are stalls detected, how does it change over time, how does it end? |

## 33.3 Scenario catalogue

### A. EPISODE company side (staff and professionals)

| ID | Scenario | Notes |
|---|---|---|
| P1 | Owner alone, holding every role | Separation of duties not yet possible; needs audited owner override (26.7) |
| P2 | Small team (2 to 5 people) | A few roles each; mandatory MFA; role templates |
| P3 | Larger team with separated duties | Finance, support, engineering, security, auditor; two-person rule enforced |
| P4 | External professionals, time-boxed | Accountant, legal and privacy counsel, penetration tester, contractors; narrow scope and expiry |
| P5 | Support contractors who may reach tenant content | Only through time-limited, reason-captured, preferably customer-approved sessions (26.4) |

### B. Direct brands (not agencies)

| ID | Scenario | Notes |
|---|---|---|
| B1 | Solo founder or single person | Simplest path; owner approves own work |
| B2 | Small team | Owner, Editor, optional Approver, Viewer |
| B3 | Brand with external freelancers | Scoped, expiring collaborator access |
| B4 | Creator or influencer | An individual without a business entity; lighter plan and legal text |
| B5 | Brand with several brands or products, one payer | Multi-brand under one organization |
| B6 | Enterprise | Departments, regional entities, SSO, security review before purchase, procurement and custom terms |

### C. Agency ecosystem

| ID | Scenario | Notes |
|---|---|---|
| C1 | Solo agency | One person serving a few clients |
| C2 | Small agency | A team, several clients |
| C3 | Large agency | Studios, teams, many clients, internal roles and margin views |
| C4 | White-label agency | Client-facing branding, possibly custom domain (open decision, 30.10) |
| C5a | Agency client: single approver, no staff | Sees shared work only |
| C5b | Agency client: small team | A few approvers and viewers |
| C5c | Agency client: several brands | One client, multiple brand spaces |
| C5d | Agency client: departments with their own approval chains | Scoped grants per department |
| C6 | Client working with several agencies | Separate grants, no cross-visibility between agencies |
| C7 | Person working for several agencies or brands | One identity, several organizations (consultant, freelancer) |
| C8 | Agency migrating existing clients and assets | Import with ownership and rights metadata |

### D. Special access patterns

| ID | Scenario | Notes |
|---|---|---|
| S1 | Mobile-only approver | Approves from a phone; limited surfaces (Part 25, mobile scope ADR) |
| S2 | Reseller or referral partner | Introduces customers; possibly earns commission; no access to their data (optional program) |
| S3 | Shared or role-based accounts | Discouraged; define the alternative (shared inboxes, delegated roles) |

### E. Before becoming a customer

| ID | Scenario | Notes |
|---|---|---|
| F1 | Visitor requests a demo | Lead pipeline in Platform Admin |
| F2 | Self-serve trial | Cost-capped trial (Part 35) |
| F3 | Sales-assisted setup by the owner | Tenant created on the customer's behalf |
| F4 | Invite-only beta or waitlist | Controlled intake |
| F5 | Returning or reactivated customer | Restore or start clean |

### F. Lifecycle transitions

| ID | Transition | Notes |
|---|---|---|
| G1 | Trial to paid | Plan, payment method, credit grant |
| G2 | Plan upgrade or downgrade | Entitlements and seats change |
| G3 | Direct brand becomes an agency workspace | No data loss (27.6) |
| G4 | Client leaves an agency and becomes direct | Ownership and data transfer rules |
| G5 | Client changes agency | Grant revoked, new grant, history rules |
| G6 | Ownership transfer | Owner leaves, becomes unreachable, or the business is sold |
| G7 | Organization merge or split | Data, members and billing implications |
| G8 | Suspension, cancellation, reactivation, export and deletion | Retention and deletion verification (31.6) |
| G9 | Member joins, moves or leaves | Joiner, mover, leaver for customer and staff |

### G. Non-human actors

| ID | Actor | Notes |
|---|---|---|
| H1 | Platform agents | Registered identity, manifest, mailbox (Part 34), budget |
| H2 | Customer-facing agents | Work for tenants under tenant isolation |
| H3 | Guide Assistant | Part 32 |
| H4 | Integrations, API keys, webhooks and OAuth connections | Ownership, rotation, revocation |

### H. Platform setup

| ID | Scenario | Notes |
|---|---|---|
| I1 | First-time platform bootstrap | Creating the first owner identity and environments safely |
| I2 | Test and synthetic tenants | Development and staging accounts that never touch real customers |
| I3 | Owner emergency recovery | Lost device, lost MFA, compromised account |

## 33.4 Scenario by dimension matrix (main scenarios)

Cells state the known requirement or **Open** where the blueprint does not yet decide.

| Scenario | D1 Initiator | D2 Payer and data owner | D3 People and roles | D4 Identity | D5 First value | D6 Connections | D7 Legal | D8 Support and lifecycle |
|---|---|---|---|---|---|---|---|---|
| P1 Owner alone | Created at bootstrap (I1) | Company | One person, all roles | Company identity, MFA, recovery plan (Open) | Command Center usable, first agent in draft-only | Payment provider, mail, GitHub | Internal | Owner break-glass, audited |
| P3 Larger team | Invitation by owner with role template | Company | Role bundles of capabilities (26.7) | Company-managed accounts, MFA mandatory | Staff Guide, supervised first period | Mailbox (Part 34), tools | Confidentiality, privacy training | Joiner, mover, leaver, periodic access review |
| B1 Solo brand | Self sign-up | The brand | One Owner | Method Open (ADR) | First approved asset fast | Website for Brand Brain, optional social | Terms, privacy, synthetic-media rules | Guide bot, Onboarding Assistant |
| B2 Small team | Self sign-up, then invitations | The brand | Owner, Editor, Approver, Viewer | Per member | Campaign through approval | Social accounts, assets | Same plus DPA option | Stall detection |
| B6 Enterprise | Sales-assisted | Contract (Open) | Departments, admins | SSO (Open) | Security review passed, pilot | Many systems | Custom terms, DPA, security questionnaire | Named success contact (Open) |
| C1 Solo agency | Self sign-up as agency | The agency | One person | Method Open | First client account and brief | Client assets | Agency terms | Guide, templates |
| C3 Large agency | Self sign-up or sales-assisted | The agency | Studios, teams, roles | SSO possible (Open) | Several clients live | Import (C8), social | Agency terms, DPA | Success contact (Open) |
| C5a Client, single approver | Invited by the agency | Agency's client relationship; billing stays with the agency (Open for direct billing) | One approver | Invitation link, sign-in method Open | Review and approve first deliverable | None | Client access terms | Agency supports first, platform second |
| C5d Client with departments | Invited by the agency | As above | Several approval chains | Per person, per department grant | Department-scoped review | Per brand | Client access terms, possibly DPA | Grants managed by the agency |
| C7 Person in several organizations | Invitations from each | Each organization | One identity, several memberships | One identity, explicit active organization | Per organization | None | Per organization | Clear organization switcher (Part 25) |
| G4 Client becomes direct | Initiated by the client or agency | Moves to the client | New Owner | Identity is retained | Continuity of work | Connections re-authorized | New terms, transfer consent | Transfer procedure with audit |

## 33.5 Cross-scenario questions to decide

1.  Sign-in methods and recovery (ADR in Phase 0). Which are allowed for customers, which are mandatory for staff?
2.  Organization verification: when is a business or domain verified, and what does verification unlock?
3.  Trial policy: duration, credit cap, whether payment details are required at sign-up.
4.  Who owns client data when an agency relationship ends (G4, G5)?
5.  Can an agency's client also have their own direct workspace under the same identity (C7)?
6.  White-label scope and custom domains (30.10).
7.  Seat and hierarchy model and how it affects pricing (HTML specification open decision).
8.  SSO tiers: which plans, and which protocols to support first.
9.  Direct billing of an agency's client by EPISODE: allowed or never.
10. Import scope and supported source formats (C8).
11. Reseller or partner program: in scope or not (S2).
12. Minimum release-1 scenario set (33.7).

## 33.6 Capabilities every scenario depends on

Invitation engine with role templates and expiry; organization types and multi-organization membership with explicit active organization; scoped grants (agency to client, collaborator); ownership transfer and succession; verification services; trial and plan lifecycle; consent and acceptance records with versions; onboarding checklist engine with progress and stall detection (feeds the Onboarding Assistant and the Guide Assistant); import tooling; offboarding, export and deletion with verification; mailbox provisioning (Part 34); audit of all of the above.

## 33.7 Release scope and acceptance

1.  The owner marks every scenario in 33.3 as **release 1**, **later** or **out**, with a reason, and the decision is stored as an ADR.
2.  For every release-1 scenario, all eight dimensions are filled in and every **Open** cell has a decision or an owner and date.
3.  Each release-1 scenario has a documented flow, a test scenario, and onboarding metrics (time to first value, stall points).
4.  Scenarios marked **later** have their data model implications checked so they can be added without migrations that break existing tenants.
5.  No release-1 flow depends on an undecided item from 33.5.

------------------------------------------------------------------------

# PART 34 --- EPISODE MAIL & IDENTITY (COMPANY MAIL FOR STAFF AND AGENTS)

**Status:** Mandatory. Extends Parts 26.5 to 26.7 and 31. Every employee and every platform agent has an address on the EPISODE domain, managed through one identity registry.

## 34.1 Purpose and scope

-   Every **employee** has an EPISODE mailbox.
-   Every **agent** has an EPISODE address registered to its agent ID.
-   **Role and shared addresses** exist for functions (support, billing, privacy, security and so on).
-   **Product mail** (invitations, verification, approvals, receipts, security notices) is sent from separate sending identities so that its reputation is isolated.

Having an address does not mean an agent may send external mail. Sending is governed by send modes and authority limits (Part 26.6).

## 34.2 Address types and naming

The domain and subdomain plan are a decision (34.12). Placeholders below use `example`.

| Type | Pattern | Example | Notes |
|---|---|---|---|
| Staff | `first.last@` primary domain | `dana.levi@example` | One mailbox per person, created at onboarding |
| Role or shared | `function@` primary domain | `support@`, `billing@`, `privacy@`, `security@`, `abuse@`, `legal@`, `partners@`, `hello@` | Shared inbox with assignment and history |
| Agent | `agent-slug@agents.` subdomain | `billing-invoicing@agents.example` | Bound to the agent ID; never reassigned; version changes do not change it |
| Product notifications | `no-reply@` or `notifications@` on a product sending subdomain | `notifications@mail.example` | Transactional only |
| Owner recovery | Reserved | | Held outside normal staff provisioning |

Rules: names are unique and immutable once issued; aliases are allowed for humans and functions; retired agent addresses are reserved and never reused; display names for agents clearly show they are AI agents.

## 34.3 Architecture options to evaluate

Do not decide before evaluation. All options keep agent credentials inside the Agent Runtime.

| Option | Description | Strength | Weakness |
|---|---|---|---|
| 1 | Every agent is a licensed mailbox with a commercial mail provider | Simple mental model, full mailbox features | Cost grows with agents; each needs credential management |
| 2 | Agent addresses are aliases or routes into an **EPISODE Mail Service**: inbound mail becomes tasks, outbound goes through an authenticated sending API with the correct From identity per agent | Low cost, full control, auditability, easy kill switch | EPISODE must build and operate more |
| 3 | Hybrid: real mailboxes for agents with extensive external correspondence, routed addresses for the rest | Balanced | Two mechanisms |

Staff mailboxes and shared inboxes use a commercial mail suite (candidates to verify, for example Google Workspace or Microsoft 365). Product mail uses a transactional email service (candidate to verify). Evaluation criteria: API access with scoped credentials, shared inbox features, audit logs, retention and legal hold, DMARC and TLS support, data location, cost per mailbox, export, and administrative controls.

## 34.4 Authentication and security

-   DNS authentication on every sending domain and subdomain: SPF, DKIM and DMARC moving to an enforcing policy, plus TLS reporting and transport security policies where supported. Reports are reviewed (Part 31).
-   **Separate sending identities** for staff mail, agent mail, product notifications and any marketing newsletters, so a problem in one does not damage the others.
-   **No agent has a mailbox password.** Agents act through scoped, rotating credentials held by the runtime and evaluated by the policy engine.
-   Staff mailboxes require MFA; external auto-forwarding is disabled by default; mailbox rules and delegation are audited.
-   Inbound protection: spam, phishing, spoofing, attachment and link scanning, and quarantine. Executable and macro attachments are blocked by default.
-   Look-alike and impersonation protection for the EPISODE domain and its key people.

## 34.5 Inbound handling

1.  Route by address to the right handler: shared inbox, Support Triage, Customer Email agent, Billing agent, or a person.
2.  Treat every inbound message and attachment as untrusted data (Part 26.6.1). It cannot change an agent's instructions, tools, permissions, recipients or amounts.
3.  Match a message to a customer record by **verified** sender and thread, never by display name. SPF, DKIM and DMARC results are signals.
4.  **No account-changing action is performed because of an email alone.** Changing a billing contact, bank details, roles or data deletion requires in-product verification.
5.  Create or update a ticket with a link to the customer record and task, and retain the raw message for audit.

## 34.6 Outbound handling

-   Send modes and authority limits follow Part 26.6: draft-only, auto-send from approved templates, or approval-required.
-   Every message from an agent carries a clear identity and AI-assistance disclosure line, with wording decided by ADR, and a route to a human.
-   Templates are versioned and approved by a human; finance and legal templates need Platform Finance or counsel approval.
-   Rate limits per agent and per recipient; suppression lists, bounce and complaint handling; unsubscribe only for non-transactional mail; a send is idempotent so a retry cannot duplicate it.
-   Human takeover: a person can take over any thread; the agent stops and leaves a handoff summary.
-   A per-agent kill switch and a global "pause all outbound" mode (Part 26.6.7).

## 34.7 Product notification mail

-   Sender identity is EPISODE, from a dedicated subdomain and sending service.
-   Transactional categories: invitation, verification, sign-in and security notices, approval requests, receipts, deadline reminders.
-   Interface-generated mail uses the fixed interface language (Part 25.9). User-authored content inside a notification (a comment or a deliverable title) is shown as written.
-   Notifications never include content the recipient is not authorized to see (Parts 26.4 and 27).
-   Delivery, bounce and complaint rates are monitored in the Mail Center (34.9).

## 34.8 Lifecycle

| Event | Mail action |
|---|---|
| Staff joins | Mailbox created from the onboarding role template, group and shared-inbox memberships assigned, MFA enrolled, welcome and Staff Guide pointers sent |
| Staff moves | Group memberships and delegations updated; access review |
| Staff leaves | Sessions revoked at once, mailbox suspended, mail routed to a named person for a defined period with audit, then archived and deleted per retention; shared-inbox access removed |
| Agent registered | Address allocated and bound to the agent ID; mapped in the registry; default capability is receive-and-route only |
| Agent suspended | Outbound disabled; inbound queued for a human |
| Agent retired | Address reserved; auto-reply points to the successor; never reassigned |
| Owner recovery | Recovery path defined outside normal provisioning (33.3 I3) |

## 34.9 Oversight and the Mail Center

The Command Center includes a **Mail Center**: send and receive volume by address, deliverability and bounce rates, complaint rates, DMARC report summaries, queue and failures, per-agent send permissions and limits, quarantined messages, an agent inbox viewer with redaction, and the kill switch controls. Owner access to staff mailbox content is an audited, reasoned process; confirm lawful policy for monitoring employees with qualified counsel for the jurisdictions concerned.

## 34.10 Records and retention

Retention per mailbox type, legal hold, export for the accountant, and links between messages, tickets, tasks and customer records. Deletion requests (Part 26.5 Privacy Request) include mail stores. Copies of invoices and financial correspondence follow the financial retention policy.

## 34.11 Synchronization with the rest of the system

-   The agent registry holds each agent's address and mail capabilities (Part 5, 26.7, 30.6).
-   Onboarding and offboarding of staff (Part 33, P1 to P5) create and remove mailboxes.
-   Guide Assistant and Staff Guide runbooks cover mail procedures (Part 32.8).
-   Assurance: DMARC report review, provider change watch for the mail provider, and an evaluation suite for email injection (Part 31).
-   Financial Intelligence tracks mail and notification costs (Part 35).

## 34.12 Decisions required

| Decision | Options |
|---|---|
| Primary domain and subdomain plan (staff, agents, product, marketing) | Owner decision, purchased and verified by the owner |
| Mail suite for staff | Evaluate candidates in 34.3 |
| Agent address model | Option 1, 2 or 3 |
| Shared inbox and ticketing tool | Evaluate with Support Triage needs |
| AI disclosure wording and which markets require it | Counsel review |
| Retention periods and employee-mail monitoring policy | Counsel review |
| Whether customer-facing agents may ever send external mail | Recommendation to evaluate: no, product notifications only |

## 34.13 Acceptance criteria

1.  DMARC is enforcing on every sending domain; separate sending identities exist for staff, agents and product mail.
2.  Every active agent has exactly one address mapped in the registry, and no agent holds a mailbox password.
3.  Seeded spoofed, phishing and prompt-injection emails cannot change recipients, amounts, permissions or any account setting.
4.  Staff joiner, mover and leaver flows are tested end to end, including immediate revocation and mail routing.
5.  The per-agent kill switch and global pause stop outbound mail within seconds.
6.  Bounce and complaint rates are monitored with alerts.
7.  Agent mail always carries the identity and disclosure line; a human can take over any thread.
8.  Mail retention, legal hold and deletion are verified (Part 31.6).

------------------------------------------------------------------------

# PART 35 --- FINANCIAL INTELLIGENCE CENTER & LOSS PREVENTION

**Status:** Mandatory. Extends Part 13, 26.2, 29 and 31. Goal: EPISODE must know the true cost of every operation **before** it runs and **after** it finishes, so that growth never creates hidden losses.

## 35.1 Principles

1.  **No unmetered cost.** Every operation that costs money has a cost record, an owner (customer, plan or platform) and, above a threshold, an estimate before it runs.
2.  **Estimate, check, approve, then run.** Before an expensive task: estimate cost, check credit balance, check budget policy, ask for approval if the limit is exceeded.
3.  **Honest numbers.** Estimates are ranges with confidence; allocations are labeled; nothing is presented as accounting-grade profit when source data is incomplete.
4.  **Deterministic enforcement.** Budget limits are enforced by the policy engine, not by agent judgment. Agents monitor, alert and propose; humans change limits.

## 35.2 Cost objects and cost record

| Cost object | Examples |
|---|---|
| Provider usage | Image and video generation, voice, avatar, language-model tokens, render compute |
| Agent runs | Tokens and tool calls per agent execution |
| Workflow runs | Total of its tasks and retries |
| Retries and failed generations | Attempts that produced nothing usable |
| Infrastructure | Compute, database, queues, egress, CDN |
| Storage | Media per tenant, retained versions |
| Payment and support costs | Processor fees, refunds, chargebacks |
| Messaging | Email and notification delivery |

Each **cost record** holds: operation ID, tenant, user, task and workflow, provider, model and version, units, unit-price version, **estimated versus actual** amounts, currency and exchange-rate date, retry index, outcome (succeeded, failed, rejected by quality, cancelled), attribution method (direct or allocated), and timestamp. Records are append-only and linked to the credit ledger (Part 13.3).

## 35.3 Attribution rules

-   **Direct costs** come from the provider response or usage export per operation.
-   **Allocated costs** (shared infrastructure) use documented allocation keys such as compute seconds, storage GB-days and request counts, applied consistently and labeled as allocated.
-   **Platform overhead** (internal agents, the Guide Assistant, assurance agents, mail) is recorded as platform cost, visible separately, and never charged to tenants unless a plan says so.
-   **Failure classification and who absorbs the cost** (policy matrix, decided by ADR):

| Failure cause | Default treatment (to evaluate) |
|---|---|
| Provider fault or outage | Platform absorbs; reserved credits released |
| Platform fault | Platform absorbs; reserved credits released |
| Rejected by automated quality gate within the attempt cap | Platform absorbs up to the cap |
| Customer-requested regeneration or changed brief | Charged |
| Invalid customer input | Charged only for work actually performed, per policy |

-   The **cost of failure** (retries plus failed generations) is a first-class metric per provider, model, content type and customer.

## 35.4 Credits versus revenue

Track cost per credit (blended and by usage type), price per credit by plan, credits granted versus consumed, breakage and expiry, subscription versus purchased credits, and revenue recognized versus credits consumed. Free and trial credits are tracked as acquisition cost. A customer, plan or usage type with negative margin is flagged automatically.

## 35.5 Profitability views

Profitability by **customer**, **plan**, **usage type** (video, image, avatar, voice, text), cohort, and direct brand versus agency, showing revenue, provider cost, infrastructure and storage cost, payment fees and gross margin, with trend and price-version context. Heavy-user detection highlights customers whose usage threatens margin. Agency delivery margins (Part 27) remain separate and never visible to the agency's clients.

## 35.6 Pre-run cost forecast and approval (core loss-prevention flow)

1.  Every task dispatched through the runtime above a configurable threshold, and every batch, calls the **Cost Estimator** before any provider call.
2.  Inputs: the operation list, content types, routing plan, current price versions, and historical retry and failure rates per provider, model and content type.
3.  Output: **low, expected and high estimates** (for example median and 90th percentile), credits required, and margin impact, each with a confidence label.
4.  The runtime checks **available credits after existing reservations** and applies the **budget policy** (35.7).
5.  Outcomes: proceed; offer to reduce scope or choose a cheaper tier; ask the customer to buy credits; or request **approval** when the estimate exceeds a limit. Platform-exposure overruns (for example heavy trial usage) go to Platform Finance or the owner.
6.  **Reserve** credits at the policy percentile (decided by ADR), release or adjust on finalize, and stop at the reserved cap.
7.  **Mid-run re-forecast:** if actual spend runs ahead of the forecast by more than a tolerance, the batch pauses and asks, instead of silently continuing.

Example: before producing 100 videos, EPISODE estimates the range, compares it with the balance, and asks for approval or a top-up before dispatching anything. The estimate is shown in the interface with the shared estimate component (Part 30.7) and labeled as an estimate.

## 35.7 Budget guards and policies

| Level | Examples |
|---|---|
| Per task, workflow and campaign | Maximum credits or cost |
| Per day and per tenant | Plan caps, trial caps, concurrency caps |
| Per provider | Monthly spend limit and commitment tracking |
| Platform-wide | Monthly cost ceiling and anomaly thresholds |

Each guard is `warn`, `require approval` or `block`, with defaults per plan and a named approver role. Expensive-operation thresholds are configuration. Changes to limits require human approval and are audited. The emergency stop (Part 26.6) can halt generation globally.

## 35.8 Loss-prevention controls

-   Trial and free-credit abuse: duplicate accounts, disposable emails, card testing, unusual usage; verify available signals with the payment provider.
-   Chargebacks, refunds and disputes: monitoring, evidence collection and trend alerts.
-   **Provider price or capability changes** detected by the change watch (Part 31.5) with automatic repricing alerts.
-   **Unmetered feature check in CI:** every costed operation must be registered with a meter; an operation without one fails the build.
-   Storage growth: quotas, lifecycle rules and cold storage for old versions.
-   Retry storms and runaway agents stopped by budgets and rate limits.
-   Margin floor per plan with alerts when a plan or customer falls below it.
-   Review of credit pricing, expiry and included credits against measured cost per credit.
-   Enterprise and custom-price guardrails: minimum margin and approval for exceptions.
-   Foreign-exchange exposure and provider minimum-commitment tracking.
-   **Reconciliation** of provider invoices and payment-provider settlements against cost and ledger records, with a variance report reviewed before month-end figures are published.

## 35.9 Financial Intelligence Center (Platform Admin surface)

Pages (archetypes from Part 30.2 are Report and Ledger, operational tier):

1.  Overview: revenue, costs, margin, alerts.
2.  Cost explorer: by provider, model, operation, tenant and period.
3.  Customer profitability.
4.  Plan and usage-type profitability.
5.  Failure and retry cost.
6.  Credit economics.
7.  Forecasts and budgets, including pending approvals.
8.  Alerts and anomalies.
9.  Reconciliation and variance.
10. Pricing lab: simulate plan or credit-price changes against historical usage, clearly labeled as hypotheses.

Every metric shows its definition, source records and freshness (Part 30.7). Access is limited to the Owner and Platform Finance; Support sees only what its capabilities allow (Part 26.7).

## 35.10 Agents involved

Cost Intelligence, Budget Control, Profitability, Pricing Intelligence, Credit Management, Billing (Part 5.3) and the Provider Cost and Anomaly Monitor (Part 26.5). They measure, alert and propose. Blocking and pausing are performed by the deterministic policy engine under the configured budget policy; limit changes need human approval.

## 35.11 Logical data entities

`cost_event`, `price_version`, `estimate`, `reservation`, `budget_policy`, `allocation_key`, `margin_snapshot`, `failure_classification`, `reconciliation_record`, linked to the immutable credit ledger. Physical schema is decided in Phase 0 ADRs.

## 35.12 Accuracy and calibration

Estimates carry ranges and confidence. Estimator error (estimate versus actual) is tracked per provider, model and content type, shown in the Center, and alerts when it exceeds a threshold. The estimator is recalibrated from actuals. Reconciliation precedes any published monthly figure.

## 35.13 Acceptance criteria

1.  Every costed operation has a cost record, and an unmetered operation fails CI.
2.  A batch above threshold produces a low, expected and high estimate, a credit check and an approval request when it exceeds a limit. A seeded test with a batch of 100 videos and insufficient credits stops before any provider call.
3.  Mid-run re-forecast pauses a batch whose spend exceeds the forecast tolerance.
4.  Failed and retried operations are classified and attributed per the policy matrix; reserved credits are released correctly.
5.  Profitability by customer, plan and usage type reconciles to the ledger and to provider invoices within a stated tolerance, and unmatched items are flagged.
6.  Margin alerts, budget guards and the emergency stop fire in tests.
7.  Estimator error is measured and displayed.
8.  No tenant can see platform costs or margins, and agency margins are invisible to the agency's clients.

## 35.14 Open decisions

| Decision | Options to evaluate |
|---|---|
| Failure-cost policy matrix (35.3) | Platform absorbs more, or customer shares more |
| Reservation percentile | Median plus buffer, or 90th percentile |
| Expensive-task thresholds and re-forecast tolerance | Per plan |
| Margin floor per plan | Owner decision |
| Trial caps and payment-at-sign-up | See Part 33.5 |
| Credit price, included credits and expiry | Pricing lab simulations |
| Currency and exchange-rate source | Verify with accountant |
| Who approves overruns | Customer admin, Platform Finance or owner by exposure |

------------------------------------------------------------------------

# PART 36 --- VISUAL ASSET & REFERENCE MANAGER

**Status:** Mandatory product capability. It **extends** the existing Asset Library (Part 2, Part 3.3, EP-0307), Brand Brain, the character bible and continuity rules (Part 29.6), the adapter contract (Part 12) and the cost model (Part 35). It must not become a parallel system.

## 36.1 Objective

Customers upload their own visual materials and use them throughout the creation of AI-generated series and episodes. An uploaded image becomes a **managed production asset** with a stable identifier, metadata, versions, relationships and usage history, not a temporary attachment. Assets serve as persistent visual references for characters, locations, objects, scenes and visual styles.

Integration rules: one asset store, one library, one permission model, one audit log. Extend existing entities and services where they exist; add new ones only where nothing equivalent exists (36.12). Before implementation, Phase 0 verifies against the repository what is already built.

## 36.2 Existing-versus-new capability matrix

Based on the blueprint only; repository reality is verified in Phase 0 (Part 38). No capability below is marked implemented.

| Capability | Status in the blueprint | Where |
|---|---|---|
| Asset Library with versions, rights and provenance, tenant isolation | Already designed | Part 2, 3.3, EP-0307, 29.12 |
| Upload validation, tenant-scoped paths, malware-scan hook | Already designed | EP-0307 |
| Character bible, reference images, continuity checks | Partially designed | 29.6 |
| Brand and product references | Partially designed | Brand Brain, 29.4 |
| Asset type catalogue (character, outfit, location, object, style, scene, background, brand and product) | Newly specified | 36.3 |
| Multi-file and mobile upload experience with per-file status | Newly specified | 36.4 |
| Optional AI image analysis with human review and no silent overwrite | Newly specified | 36.6 |
| Persistent character profiles with version history and retrieval | Partially designed, extended | 36.7 |
| Scene reference selection with roles, priority and conflict resolution | Newly specified | 36.8 |
| Passing references through provider adapters by verified capability | Partially designed, extended | Part 12, 37.5 |
| Traceability from generated scene to the exact asset versions used | Partially designed, extended | 29.12, 36.9 |
| Upload rights confirmation and moderation | Partially designed, extended | 29.9, Part 9 |
| Retention, deletion verification and storage quotas | Partially designed, extended | 31.6, Part 35 |

Implementation status of every row: **not implemented** until evidence exists.

## 36.3 Asset types

Asset types are data in a registry. Adding a type means adding a registry row, validators, metadata schema, UI form definition and tests, with no change to core logic.

| Asset type | Purpose | Can be linked to |
|---|---|---|
| Character reference | Face, body and identity of a character | Series, character |
| Character appearance and outfit | Clothing, accessories, variants | Character, scene |
| Location and environment | Places, interiors, landscapes | Series, location, scene |
| Object and prop | Vehicles, products, items | Series, object, scene |
| Visual style | Art direction, palette, lighting, rendering style | Series, episode, scene |
| Scene-specific reference | A one-off image for a single scene | Scene |
| Background image | Backdrops and plates | Scene, location |
| Brand and product reference | Logos, packaging, product shots | Brand Brain, campaign, scene |

Formats at first release: PNG, JPG, JPEG and WEBP. Size, dimension and count limits are configuration. SVG and other active-content formats are excluded until a separate security review.

## 36.4 Customer upload experience

A dedicated upload experience inside series creation and the production workflow (Guided flow and Studio archetypes, Part 30.2). Customers can:

-   Upload one or many images from desktop and mobile (gallery or camera), with drag and drop on desktop.
-   See per-file progress, validation results and clear errors, and retry a single failed file.
-   Preview each image, then add a name and description and choose an asset category.
-   Associate the asset with a series and with specific characters, locations, objects or scenes.
-   Replace or update an asset (creates a new version; earlier versions remain and keep their usage history).
-   Remove an asset when permitted. An asset used by approved or delivered episodes is **archived**, not hard-deleted, until the retention policy allows deletion.
-   Reuse previously uploaded assets across all episodes of the same series.

Duplicate detection by content hash warns before storing a copy. Upload state survives a page reload where the browser allows.

## 36.5 Asset Library extension

The library provides: centralized storage; metadata (name, description, type, tags, rights, source); categorization; ownership and organization isolation; series-level and project-level associations; versioning; created and modified timestamps; file size, format and dimensions; previews and thumbnails; search and filters (type, series, character, location, tag, color, status, date); usage history (which scenes, episodes and generations used which version); and reference-image relationships. Every asset has a stable internal identifier that never changes across versions.

## 36.6 AI image analysis

Optional per organization and per upload. A vision model, called through the provider adapters, may extract: main subject, character appearance, clothing and accessories, dominant colors, environment and background, objects and props, visual style and descriptive attributes.

Rules:

-   Three kinds of metadata are stored separately and never merged: `customer_provided`, `ai_suggested` (with model, version, confidence and time) and `customer_verified`.
-   **AI analysis never silently overwrites customer-provided information.** Suggestions are shown for the customer to accept, edit or reject.
-   The provider's data-use terms are verified before any customer image is sent (Part 12.1 checklist). Analysis cost is recorded (Part 35).
-   Analysis results are tenant-private and are not used across customers.

## 36.7 Character Reference Management

Each character has a persistent profile: character ID, name, reference images, appearance description, visual characteristics, outfit references, related assets, associated series and version history. This is the profile behind the character bible of Part 29.6.

-   When generating later scenes and episodes, the system retrieves the relevant profile and references through the Reference Resolution Service (36.13).
-   Where the selected provider supports reference images or character consistency, the adapter passes the references and description through the provider's **documented** mechanism. No provider is assumed to behave like another; each has its own adapter and capability record (37.5).
-   Profile changes create new versions. A scene always records the profile version it used.
-   Consistency is evaluated per Part 37.7; the system never claims perfect consistency.

## 36.8 Scene reference integration

In the episode and scene editor, customers select previously uploaded assets for each scene: for example Character A in Scene 1, the living-room reference in Scene 2, a specific vehicle in Scene 3, and the series visual style across all scenes.

**Reference roles:** required, optional, style, character, environment, object, scene-specific.

**Priority and conflict resolution (deterministic, recorded):**

1.  Required scene-specific references first.
2.  Required character references (with the selected outfit variant).
3.  Required environment and object references.
4.  Series visual style, applied to every scene unless a scene overrides it.
5.  Optional references, in the order the customer ranked them.

Conflicts and limits:

-   Two references for one role that contradict each other (for example two outfits for one character): the scene-specific or explicitly selected one wins; otherwise the system asks the customer.
-   If the number of references exceeds what a provider accepts, the router first looks for a provider that accepts them. If none exists, optional references are dropped in reverse priority and the customer is told. **Required references are never dropped silently.** If they cannot be satisfied, the scene is blocked and the customer chooses an alternative.
-   Customers can reorder priorities per scene.
-   Each generation stores a `reference_resolution` record: references requested, accepted, dropped, order sent, provider and model, and the reason for each decision.

## 36.9 Production integration

```text
Upload image -> validate -> store asset -> analyze (optional) -> create metadata
 -> assign to series / character / location / object
 -> select in scene -> resolve references (36.8)
 -> classify scene and route (Part 37) -> pass references to a compatible provider
 -> generate -> quality evaluation (37.10) -> store output and asset relationships
```

Traceability is mandatory: every generated scene links to the exact asset versions, profile versions, resolution record, routing decision, provider job and cost records that produced it. Reproducibility is best effort and is stated as such.

## 36.10 Storage and infrastructure

Use the existing GCP architecture (Part 10) after evaluating the current implementation. Requirements:

-   Private object storage with tenant-scoped paths and access control; **no public URLs for private customer assets**.
-   Short-lived signed upload and download URLs issued only after authorization.
-   File validation: content type by inspecting the file, size, dimension and decompression limits, rejection of polyglot and malformed files, malware-scan hook, and optional removal of sensitive embedded metadata such as location data.
-   Thumbnail and preview generation as background jobs, with their own failure handling.
-   Lifecycle policies, retention and deletion rules with verified deletion across stores (Part 31.6), storage quotas per plan and storage cost tracking (Part 35).
-   Backup and recovery per the platform policy; restore tests include assets.

## 36.11 Rights and safety

-   The customer confirms they have permission to use the uploaded material. The confirmation (who, when, wording version) is stored.
-   Rights metadata: source, license or usage scope, expiry, and flags for depicted real people and for third-party brands.
-   Real-person likeness follows the consent rules of Part 29.9.
-   Content moderation at upload and again before generation, with a clear customer message and an admin review queue for borderline cases.
-   **Uploading an image does not automatically grant EPISODE commercial usage rights.** Terms grant only the license needed to provide the service; any wider use needs explicit, separate consent.
-   Access restrictions, audit logging of uploads, views, downloads, changes and deletions, and privacy and retention controls per Parts 9 and 26.4.

## 36.12 Data model: reuse before adding

Inspect the current schema first. Logical entities and their treatment:

| Entity | Treatment |
|---|---|
| `assets`, `asset_versions` | Extend the existing Asset Library tables if present |
| `asset_relationships` | New, or generalize existing association tables |
| `asset_usage` | New, linked to generation jobs and scenes |
| `asset_types` | New registry |
| `character_profiles`, `character_references` | Extend the character bible entities of 29.6 |
| `scene_references`, `reference_resolutions` | New |
| `asset_metadata_suggestions` | New (separate from customer data, 36.6) |
| `rights_confirmations` | Extend consent and rights records of 29.9 |

Every table carries organization ownership, constraints, indexes for the main queries and audit fields (Part 11.2). Physical schema is decided by ADR after the repository review.

## 36.13 Services (modules of the modular monolith)

Asset Upload Service; Asset Management Service; Image Analysis Service; Reference Resolution Service (retrieves profiles and assets, applies 36.8, returns an ordered reference set for a given provider capability). Each is a module with clear interfaces, using the existing service conventions and asynchronous jobs for analysis and thumbnails. No new microservices.

## 36.14 Interface requirements

Pages follow Part 30: upload (Guided flow and Gallery archetypes), asset detail drawer, character profile page (Studio archetype), scene editor reference panel (Studio). Required states: uploading, validating, rejected with reason, analyzing, awaiting verification, ready, archived. Mobile upload, keyboard and screen-reader support, reduced-motion-safe progress, and Guide Assistant coverage (Part 32).

## 36.15 Security requirements

Authentication and authorization on every route; tenant isolation tests for storage paths and signed URLs; IDOR tests; upload attack tests (oversized, corrupted, polyglot, decompression bombs); rate limits on uploads and analysis; audit for every change; secrets never in assets or logs; Red Team gates apply (Part 39).

## 36.16 Required tests

Single and multiple upload; invalid image rejection; metadata creation; association with a series; association with a character; reuse across episodes; version update and history; tenant isolation; unauthorized access; AI suggestions never overwrite customer data; priority and conflict resolution; reference dropping with customer notice; required reference blocking; signed URL expiry; deletion and retention verification; rights confirmation stored; moderation rejection; thumbnail failure recovery.

## 36.17 Acceptance criteria

1.  A customer uploads several images from a phone and a desktop, sees progress and errors, and each image becomes an asset with metadata and a stable ID.
2.  Assets can be associated with a series, character, location, object or scene and reused across all episodes of the series.
3.  Replacing an asset creates a version and preserves history and usage.
4.  AI analysis suggestions are reviewable and never overwrite customer data.
5.  Each generated scene shows which asset versions and which resolution record it used.
6.  Required references are never dropped silently.
7.  No private asset is reachable without authorization; signed URLs expire.
8.  Rights confirmation, moderation, audit and retention behave as specified, and independent QA and the Code Red Team gate pass.

## 36.18 Dependencies and status

Depends on Parts 2, 3, 9, 10, 11, 12, 29, 30, 31, 35 and 37. Implementation status of every item: **not implemented**; capability status follows Part 22 and `plan.json`.

------------------------------------------------------------------------

# PART 37 --- INTELLIGENT PRODUCTION ROUTER

**Status:** Mandatory product capability. It **extends** the provider adapter contract and model registry (Part 12, EP-0401 to EP-0403), the tiers and quality gates of Part 29, the cost model and estimator of Part 35 and the change watch of Part 31.5. It adds scene classification, capability-aware routing, fallback, consistency evaluation and administrative controls.

## 37.1 Objective and principle

EPISODE chooses the most suitable AI provider and model for each production task and scene. **EPISODE owns the complete production workflow, asset management, orchestration, routing decisions, quality control, customer experience and billing logic. External providers are interchangeable production engines, not the owners of the production process.** The platform must not depend permanently on one provider, and the router is provider-agnostic and extensible.

## 37.2 Existing-versus-new capability matrix

Blueprint-level only; repository reality is verified in Phase 0.

| Capability | Status in the blueprint | Where |
|---|---|---|
| Provider adapter contract, job lifecycle, retries with unknown-outcome rule | Already designed | EP-0401, EP-0403 |
| Model registry and routing by task type, quality, latency, availability, price | Partially designed | EP-0402 |
| Cost estimator, budget guards, failure-cost policy, reconciliation | Already designed | Part 35 |
| Quality rubric and gates; benchmark before commitment | Already designed | 29.7, 29.10 |
| Provider and platform change watch | Already designed | 31.5 |
| Scene classification into required capabilities | Newly specified | 37.4 |
| Capability registry with provenance and staleness | Partially designed, extended | 37.5 |
| Two-stage routing with weights, explanation and decision history | Newly specified | 37.6 |
| Dedicated consistency evaluation | Partially designed, extended | 29.6, 37.7 |
| Fallback that verifies mandatory capabilities | Partially designed, extended | 37.9 |
| Per-task-type provider benchmarks | Partially designed, extended | 29.10, 37.11 |
| Spending limits per series, episode and production job | Partially designed, extended | 35.7 |
| Platform Admin routing controls | Newly specified | 37.13 |
| Customer production transparency | Newly specified | 37.12 |

Implementation status of every row: **not implemented** until evidence exists.

## 37.3 Providers and verification

Candidate providers include Google Veo, Runway, Kling AI, HeyGen and additional image and video generation providers, with ElevenLabs and others for voice and audio. They are candidates only. Before any integration, record in the **Provider Integration Matrix** (`docs/integrations/`) from current official sources:

official API availability; authentication; commercial usage terms; supported generation modes; reference-image support; character-consistency features; duration limits; resolution options; pricing; rate limits; asynchronous job handling; geographic availability; data retention and use of customer data.

Only technically and commercially accessible integrations are implemented. A mock or sandbox double is a labeled test tool, never presented as a production integration.

## 37.4 Scene classification

Before generating a scene, a Scene Classifier (agent plus deterministic rules, human-overridable) produces a `scene_profile`:

| Attribute | Examples |
|---|---|
| Scene type | Character dialogue, multi-character interaction, cinematic environment, action sequence, establishing shot, character close-up, transition, narration |
| Animation style | As defined by the series style |
| Characters | Presence and number |
| Dialogue and lip-sync | Required or not, language |
| Camera movement | Static, pan, complex |
| Action and environment complexity | Low, medium, high |
| References | Number and roles from 36.8 |
| Required visual quality | Draft, standard, high |
| Expected duration | Seconds |

The profile yields **mandatory capabilities** (must be met) and **preferred capabilities** (scored). The classification is stored with the scene and is part of the routing decision record.

## 37.5 Provider capability registry

A central, configurable registry of providers and models. It is data, editable without changing orchestration code. Each record holds: provider and model IDs; supported task types; supported image references (count, roles); character-consistency capabilities; lip-sync; audio generation; duration limits; resolutions; quality characteristics; pricing and price version; rate limits; availability and region; latency metrics; known limitations; and **provenance** for each capability: `documented`, `benchmarked` or `assumed`, with source link and verification date.

Rules: mandatory requirements may only be matched against `documented` or `benchmarked` capabilities; stale records are flagged by the change watch (31.5); changes are audited and require approval (37.13). Nothing is hard-coded that could become outdated.

## 37.6 Routing decision

1.  **Hard filter.** Remove candidates that cannot satisfy mandatory capabilities, are unavailable or disabled, are unavailable in the customer's region, violate content policy, or cannot be afforded within the customer's credits and budgets.
2.  **Weighted score** over the remaining candidates: scene requirements fit, character consistency, visual quality, reference compatibility, estimated cost, expected time, availability and health, historical success for this task type, customer plan and credit limits, and episode budget. Weights are configurable globally, per plan, per task type and, within bounds, per customer.
3.  **Selection** of the top candidate plus an ordered fallback chain.
4.  **Explanation record** for every decision: inputs, candidates considered, those rejected with the reason, scores, weight and policy versions, the choice, and the cost estimate.

Rules: **never choose a provider because it is cheapest alone; never choose one that cannot meet mandatory requirements.** The same inputs and policy version give the same decision. Experimental or benchmark traffic runs only on internal jobs unless the owner explicitly enables a capped pilot.

## 37.6a Scene-level versus job-level routing

Routing applies per scene and per task type (script, image, video, voice, avatar, render). A series can use several providers across scenes; the cost of switching provider is weighed against the consistency risk, and the system warns when an episode would mix engines in a way that threatens visual consistency.

## 37.7 Character consistency evaluation

A dedicated mechanism evaluates appearance, facial characteristics, clothing, colors, accessories and general identity across scenes and episodes, comparing each output with the character profile and recent accepted scenes using vision-model evaluation and image-similarity signals. Results are scores with confidence. Uncertain or borderline cases go to a **human review queue**. Character production history is kept per profile version. Scores feed provider benchmarks by task type. The system never claims consistency the provider cannot guarantee.

## 37.8 Cost optimization and ledger

The router uses the Cost Estimator (Part 35.6) and the shared cost model. It considers provider and model pricing, duration, resolution, settings, expected retries and failures, credit consumption and customer budget. Before expensive production, a cost estimate is shown and approval is requested when limits would be exceeded.

-   **Production cost ledger = cost events of production jobs plus the immutable credit ledger** (Part 35.2, 13.3). No parallel ledger is created.
-   Estimated versus actual cost is tracked per scene, episode and series.
-   Spending limits are configurable per **customer, series, episode and production job**, each warn, require approval or block (extends 35.7).
-   Idempotency keys on every generation prevent duplicate jobs and duplicate charges; retries and regenerations are capped.

## 37.9 Automatic fallback and retry

Fallback triggers: provider unavailable, job failed, timeout, rate limit, or inability to satisfy a required capability.

-   The fallback provider must satisfy the **mandatory requirements** of the scene. **Important visual requirements are never silently degraded.** If no eligible provider remains, the system pauses the scene and asks the customer or escalates, with options.
-   After a timeout the outcome is unknown: reconcile with the provider before any retry (EP-0403).
-   Record: original provider, fallback provider, failure reason, retry count, additional cost, final result.
-   Retry policy is configurable per task type: attempts, backoff with jitter, cost cap and fallback-chain length. Who absorbs the cost follows the failure policy matrix (35.3).
-   No endless loops: attempts and regenerations always have hard caps.

## 37.10 Quality control after generation

A quality evaluation stage follows every generation and extends the rubric of Part 29.7: visual quality, character consistency, reference adherence, scene completion, technical validity, duration, resolution, and audio and lip-sync where applicable. Thresholds are configurable per task type and quality level.

A scene that fails is marked for regeneration, an alternative provider is suggested, manual approval is possible, and the reason is recorded. **Automatic regeneration is capped and never indefinite.** Agent scores route work; they do not approve it (29.7).

## 37.11 Provider performance benchmarking

Track per provider, model, **task type** and language: success and failure rate, average generation time, actual cost, quality score, consistency score, reference adherence score and retry frequency. Benchmarks are kept separate by task type because a provider may excel at dialogue and fail at complex animation. A minimum sample size is required before metrics influence routing weights; weight changes proposed from benchmarks need human approval. Drift detection alerts when a model's performance changes.

## 37.12 Production transparency

Customers see scene generation status, production progress, an estimated completion time where reliable, credit consumption, failed-scene notifications and regeneration options, without internal technical detail. Whether the names of providers are shown is a decision for the owner (to be made with counsel and the provider terms). Platform administrators see detailed provider and model execution logs, with sensitive content redacted.

## 37.13 Platform Admin controls

Extend the existing Platform Admin (Part 26); no second admin system. Owner-and-authorized-staff only, through capabilities (26.7):

enable or disable providers and models; configure routing priorities, quality thresholds, cost weights and fallback rules; monitor provider health; review performance benchmarks and generation costs; manage customer production limits; review failed jobs; manage asset storage usage.

Controls: every change is audited, versioned and reversible; changes that affect cost or routing materially require the two-person rule (26.7); an offline **what-if simulation** shows the effect of a routing change on historical jobs before activation. Customers never receive provider credentials, global pricing configuration or routing controls.

## 37.14 Data model: reuse before adding

| Entity | Treatment |
|---|---|
| `provider_registry`, `provider_models`, `provider_capabilities` | Extend the model registry of EP-0402 |
| `routing_policies`, `routing_decisions` | New |
| `scene_profiles` | New |
| `generation_jobs`, `generation_attempts` | Extend the job lifecycle of EP-0403 |
| `quality_evaluations` | Extend the quality gate records of 29.7 |
| `consistency_evaluations` | New |
| `provider_benchmarks` | Extend 29.10 benchmark records |
| `production_cost_ledger` | **Not a new table:** a view over cost events and the credit ledger |
| `spending_limits` | Extend the budget policies of 35.7 |

Relationships, indexes, constraints, tenant isolation and audit fields follow Part 11.2.

## 37.15 Services

Provider Registry Service; Intelligent Routing Service; Generation Orchestration Service; Quality Evaluation Service; Cost Optimization Service (the Cost Estimator of Part 35); plus the Reference Resolution Service of Part 36.13. They are modules of the modular monolith with asynchronous jobs through the existing queues (Part 10.2). No new microservices without measured need.

## 37.16 Security and reliability

Authentication and authorization; tenant isolation; provider credentials only in the secret manager, never visible to customers; signed and verified webhooks; rate limiting and rate-limit handling; idempotency; retry policies; audit logs; error handling; observability and provider health checks; data retention; backup and recovery; and Red Team gates (Part 39).

## 37.17 Required tests

Scene classification; capability matching; lowest-cost eligible provider selection; quality-priority routing; character-reference compatibility; hard-filter correctness (ineligible never chosen); provider failure fallback; fallback never degrades mandatory requirements; rate-limit handling; retry limits; budget enforcement per customer, series, episode and job; cost-calculation accuracy; estimate versus actual; quality evaluation and capped regeneration; decision determinism; routing decision audit history; admin changes audited and reversible; customers cannot access routing controls or credentials.

**End-to-end production scenario (acceptance test):**

1.  A customer creates a new series.
2.  Uploads a character image.
3.  Uploads a location image.
4.  The system analyzes and registers both assets.
5.  The customer creates an episode.
6.  Assigns the character and location references to scenes.
7.  EPISODE classifies each scene.
8.  EPISODE selects suitable providers.
9.  Generation jobs run.
10. Results undergo quality evaluation.
11. Failed scenes follow the fallback rules.
12. The episode is assembled.
13. Production costs and credits are recorded.
14. The final episode is delivered.

Run it against sandbox or verified providers, with failure injection at steps 9 to 11.

## 37.18 Acceptance criteria

1.  Every scene has a stored profile and a routing decision with an explanation.
2.  No decision selects a provider that cannot meet a mandatory requirement or exceeds a limit; cheapest-only selection never occurs in tests.
3.  The registry changes capabilities and prices without code changes to orchestration.
4.  Fallback preserves mandatory requirements, records every attempt and its cost, and stops at the configured caps.
5.  Estimated and actual costs are recorded for scene, episode and series; spending limits block or request approval as configured.
6.  Consistency and quality evaluation route uncertain cases to humans.
7.  Benchmarks are separated by task type and influence routing only after the minimum sample.
8.  The end-to-end scenario passes with injected failures, and the Code Red Team gate and independent QA pass.

## 37.19 Dependencies and status

Depends on Parts 10 to 13, 25, 26, 29, 31, 35 and 36. Implementation status of every item: **not implemented**.

------------------------------------------------------------------------

# PART 38 --- PRE-DEVELOPMENT AUDIT GATE

**Status:** Mandatory gate. No development begins until the audit is complete, the readiness decision permits it and the owner approves. The executable form of this Part is `EPISODE_PreDevelopment_Audit_Prompt.md`. It extends Part 22, Part 23 and Phase 0 of Part 19, and it embeds the Plan Red Team of Part 39.

## 38.1 Purpose

An independent, critical, end-to-end audit of the whole specification before code is written, to confirm that the product is fully specified from business requirements through architecture, database, backend, frontend, AI orchestration, infrastructure, security, testing, deployment, billing and operations. The audit finds gaps, contradictions, duplicates and uncovered requirements. It is an audit, not an implementation task, and the existing blueprint is not assumed complete because it is detailed.

## 38.2 Auditor role and independence

The auditor acts as principal software architect, product architect, AI systems engineer, DevOps architect, QA architect and SaaS security reviewer. It is independent of the authors of the plan, challenges every assumption, and does not modify the plan during the audit except to write audit documents. The auditor does not start coding.

## 38.3 Phases

| Phase | Content |
|---|---|
| 1 | Complete project inspection: every document, and the source code, configuration, environments and migrations if they exist. Identify contradictions between documents and code |
| 2 | End-to-end product coverage audit across the domains in 38.4 |
| 3 | Requirements traceability: for each requirement, purpose, workflow, frontend component, backend service, data entity, API, external dependency, security requirement, test coverage, documentation reference, status |
| 4 | Cross-document consistency: conflicts, terminology, duplicates, missing dependencies, database and API mismatches, frontend and backend inconsistencies, missing admin capabilities, billing logic, provider assumptions, missing error handling, unclear ownership. Check that the markdown, the HTML specification, the database specification and the main prompt describe the same product |
| 5 | Real-world technical validation of every external provider and infrastructure dependency (availability, documentation, authentication, pricing, limits, rights, capabilities, restrictions, data retention, regions). Separate confirmed capabilities from assumptions |
| 6 | Failure scenario audit with detection, handling, recovery, customer notification, admin visibility, logging, financial handling and testing for each scenario |
| 6b | **Plan Red Team review** (Part 39, Gate 1): adversarial review of the plan with proposed amendments |
| 7 | Security and SaaS readiness |
| 8 | Testing completeness, including requirements that cannot be tested because they are under-specified |
| 9 | Prioritized gap analysis |
| 10 | Audit deliverables (38.6) |
| 11 | Development readiness decision (38.7) |

## 38.4 Coverage domains

**A. Product and customer experience:** registration and authentication, organizations and workspaces, plans, series and episodes, production workflows, asset uploads and library, characters, scene editor, preview, approval, delivery, revisions, notifications, support.
**B. AI production architecture:** agents and orchestration, script, story, character, image, video, voice, music and sound, scene generation, character consistency, references, multi-provider routing, capability registry, cost optimization, fallback, quality evaluation, rendering and assembly.
**C. Visual Asset and Reference Manager (Part 36)** and **D. Intelligent Production Router (Part 37):** every item in those Parts, end to end.
**E. Billing and credits (Parts 13, 35):** subscriptions, credit packages, consumption, reservations, refunds, failed generations, duplicate-charge prevention, provider cost tracking, invoices, payment failures, cancellation, usage limits, profitability.
**F. Platform administration (Part 26):** customers, subscriptions, billing, providers, models, credentials, routing rules, jobs, storage, costs, quality, failed jobs, support, health, audit, analytics, settings. It is an owner-facing internal system, not a customer feature.
**G. Infrastructure and engineering:** GCP architecture, environments, database, storage, jobs and queues, caching, API and secrets security, logging, monitoring, error tracking, CI/CD, branching, deployments, migrations, backups, disaster recovery, scalability, cost controls.
**H. Added in v1.3:** access and onboarding scenarios (Part 33), EPISODE mail (Part 34), Financial Intelligence Center (Part 35), Guide Assistant (Part 32), assurance coverage (Part 31), Red Team (Part 39), creative quality and UI synchronization (Parts 29, 30).

## 38.5 Statuses and priorities

Requirement status: **COMPLETE** (fully specified, including implementation requirements and acceptance criteria), **PARTIAL**, **MISSING**, **CONFLICT**, **UNVERIFIED**. A requirement is never COMPLETE merely because a document mentions it.

Gap priority: **P0** critical (resolve before development begins: core architecture, data integrity, security, financial correctness, fundamental function); **P1** high (resolve before the relevant module starts); **P2** medium (during implementation); **P3** future.

Each gap records: ID, description, why it matters, affected modules, risk, recommended solution, required documentation changes, dependencies, acceptance criteria, priority. No artificial gaps.

## 38.6 Deliverables (`docs/audit/`)

`PRE_DEVELOPMENT_AUDIT.md`, `REQUIREMENTS_TRACEABILITY_MATRIX.md`, `ARCHITECTURE_GAP_ANALYSIS.md`, `CROSS_DOCUMENT_CONSISTENCY_REPORT.md`, `PROVIDER_TECHNICAL_VALIDATION.md`, `SECURITY_AND_OPERATIONAL_READINESS.md`, `TESTING_COVERAGE_AUDIT.md`, `PRE_DEVELOPMENT_ACTION_PLAN.md`, plus `RED_TEAM_PLAN_REVIEW.md` (Part 39) and an executive summary in the main project documentation. Existing documents are not overwritten unnecessarily.

## 38.7 Readiness decision

Score 0 to 100 with evidence for each domain: product completeness, architecture, database, backend, frontend, AI integration, billing, security, infrastructure, testing, deployment. One overall decision:

-   **NOT READY:** critical architectural gaps remain.
-   **CONDITIONALLY READY:** core architecture is defined, specific gaps must be closed.
-   **READY FOR DEVELOPMENT:** all critical requirements are sufficiently specified.

**No READY decision while any P0 gap remains. A high score never overrides a critical unresolved issue.** The auditor waits for the owner's approval before further architectural change.

## 38.8 Working order

1.  Update the plan (blueprint, guide, HTML specification, prompts).
2.  Independent audit (this Part).
3.  Correct every P0 and P1 gap in the documents.
4.  **Re-audit**: closures are verified against evidence, not accepted on claim; regressions and new gaps are reported only with justification.
5.  The owner approves the start of development. Only then does Phase 1 of the Build Guide begin.

Gate G0 in the Build Guide encodes this order.

## 38.9 Acceptance criteria

1.  All eight audit documents and the Red Team plan review exist with evidence links.
2.  Every requirement has a traceability status; none is COMPLETE without acceptance criteria.
3.  Every external dependency has a validation entry separating confirmed from assumed.
4.  Zero open P0 gaps and an owner-approved plan for P1 gaps before development starts.
5.  The re-audit confirms closures and records the final readiness decision and the owner's approval.

------------------------------------------------------------------------

# PART 39 --- RED TEAM: PLAN AND CODE

**Status:** Mandatory agent team with its own Team Leader. It extends the agent organization (Part 5), the Security Team (6.3), independent QA (6.2) and the assurance model (Part 31). The Red Team works at **two gates**: it attacks the **plan** before development, and it attacks the **code** after implementation.

## 39.1 Purpose

Adversarial review is built into the organization, not left to chance. At Gate 1 the Red Team studies the plan for security weaknesses and gaps and **proposes amendments to the plan**. At Gate 2 it studies the implemented code and **proposes fixes to the agent that wrote the code**. Findings loop back until closed or explicitly accepted by a human.

## 39.2 Relationship to other teams

| Team | Question it answers | Mode |
|---|---|---|
| Security Team (6.3) | Is the platform defended and compliant, and is this release security-approved? | Defensive governance, continuous |
| Independent QA (6.2) | Does the running system behave as specified? | Black-box functional testing |
| **Red Team (this Part)** | How would an attacker or abuser defeat the plan or the code, and what is the fix? | Adversarial analysis at two gates |

None overrides another. Red Team findings enter the common findings lifecycle (31.11). A critical Red Team finding blocks phase exit and release exactly like a critical Security finding.

## 39.3 Organization

The **Red Team Team Leader** is a Level 2 Team Leader under the Chief Orchestrator. It scopes each engagement, assigns specialists, deduplicates and ranks findings, assigns severity, reviews fix proposals, decides retests, and reports to the Orchestrator and the owner. It cannot change the plan or the code.

| Specialist agent | Purpose | Gate |
|---|---|---|
| Threat Modeling | Attack surfaces, trust boundaries and abuse cases for each Part and module | 1 |
| Plan Gap Analysis | Missing requirements, failure scenarios and cross-document inconsistencies that affect security, data or money | 1 |
| Business Logic and Abuse | Billing, credits, trial, refund, estimate and budget bypass, routing manipulation | 1 and 2 |
| Tenant and Access Attack | Tenant isolation, IDOR, role escalation, grant abuse, support-session abuse | 1 and 2 |
| AI and Agent Abuse | Prompt injection, tool misuse, memory poisoning, cross-agent escalation, abuse of the Guide Assistant and mail agents | 1 and 2 |
| Upload, Storage and Provider Attack | File upload attacks, signed URL misuse, asset exfiltration, spoofed provider webhooks, unsafe provider responses | 1 and 2 |
| Infrastructure and Supply Chain Attack | IAM, secrets, CI/CD, dependencies, containers, environment separation | 1 and 2 |
| Code Security Review | Review of changed and affected code for vulnerabilities, with reproducible failing tests | 2 |
| Remediation Advisor | Turns findings into fix proposals: plan amendments at Gate 1, typed change requests to the code-writing agent at Gate 2 | 1 and 2 |

## 39.4 Gate 1: Plan Red Team

**When:** during the Pre-Development Audit (Phase 6b of Part 38), before each phase begins, and before each new Part or module is implemented (for example Parts 36 and 37).

**Inputs:** the plan documents, ADRs, requirement matrix, architecture and database design, provider validation, prior findings.

**Method:** threat modeling, abuse cases, gap and failure-scenario analysis, and consistency checks on everything affecting security, data and money.

**Output:** findings with severity and, for each, a **proposed plan amendment**: which document, the proposed text or ADR, the new or changed requirement, acceptance criteria and the test that will prove it.

**Flow:** findings → plan owners (Architecture and Documentation agents with human review) apply amendments through a pull request → the Red Team re-reviews the amended text → close. **Exit:** no open critical or high plan finding, or an owner-approved exception with an expiry date.

## 39.5 Gate 2: Code Red Team

**When:** after implementation of each task and phase and before phase exit; on every release candidate; and before any production release.

**Inputs:** the code and its tests, the runtime configuration in non-production environments, the threat model and plan (for coverage), prior findings.

**Method:** security review of the diff and the affected modules, abuse testing in DEV and STAGING with synthetic data, dependency and configuration review.

**Output:** findings with evidence (a minimal, reproducible test case, never a reusable exploit tool), severity and a **fix proposal sent as a typed change request to the Platform Engineering agent that wrote the code**, linked to the finding.

**Flow:** change request → the engineering agent fixes on the task branch and adds a regression test → CI → Red Team retest → independent QA confirmation for high and critical findings → close. **Exit:** no open critical or high code finding, or an owner-approved exception with an expiry date.

## 39.6 Rules of engagement

-   Only against EPISODE's own non-production environments and repositories, with synthetic data. Never production, never third-party systems, never real customers or people, and never the providers' services beyond their documented, permitted use.
-   No destructive tests outside sandboxes; resource, time and cost caps per engagement (Part 35); a kill switch.
-   Evidence is a minimal reproducible test. No weaponized or reusable exploit tooling is produced or stored.
-   Secrets found are reported and rotated, never copied into reports.
-   Every action is logged and attributable to a specific agent and engagement.

## 39.7 Independence and permissions

-   Read-only access to plan and code; write access only to the findings tracker and to engagement reports. Red Team agents do not push code or edit the plan.
-   They cannot approve fixes to their own findings. Closure needs Red Team retest and, for high and critical findings, independent QA confirmation.
-   Separate credentials and a published permission manifest reviewed by Security (26.7). No access to production secrets or data.
-   The code-writing agents cannot edit or close Red Team findings.

## 39.8 Loop control

Each finding set has a maximum number of fix rounds (default three) and a time and cost budget. If a finding is unresolved after the limit, it escalates to the owner to decide among accept risk with expiry, redesign or defer. Findings are deduplicated across rounds. There is no unbounded agent-to-agent loop.

## 39.9 Severity and response

| Severity | Definition | Effect |
|---|---|---|
| Critical | Exploitable path to cross-tenant access, financial loss, data exposure, privilege escalation or loss of integrity | Blocks phase exit and release; maps to P0 at Gate 1 |
| High | Serious weakness requiring a non-trivial precondition | Blocks phase exit unless an owner-approved exception exists; maps to P1 |
| Medium | Weakness with limited impact or strong mitigations | Fix within the phase; maps to P2 |
| Low | Hardening or defense in depth | Backlog; maps to P3 |

Target response times are configuration owned by the Security Team Leader and the owner.

## 39.10 Finding record

Finding ID; gate; target (plan section, or file and commit); category (spoofing, tampering, repudiation, disclosure, denial of service, privilege escalation, business-logic abuse, AI and agent abuse, supply chain); description; evidence; impact; likelihood; severity; proposed fix (plan amendment or change request); required tests; owner; status; retest results; exception with approver and expiry.

## 39.11 Integration

-   Agent registry, manifests and the agent tree include the Red Team and its specialists.
-   The Command Center includes a **Red Team Center**: open findings by severity and gate, rounds used, time to close, coverage by Part and module, and pending exceptions.
-   The pull-request template carries a Red Team gate result; CI blocks phase exit on open critical or high findings.
-   The coverage map (31.3) gains Red Team rows, and the agent evaluation suites (31.4) receive a regression case for every confirmed finding.
-   Red Team runs are costed and budgeted (Part 35).

## 39.12 Honest limits

Findings and passes are always reported with scope and coverage. "No findings within the stated scope" is not "secure". Agents miss issues, so the external human penetration test remains required before launch (31.12).

## 39.13 Acceptance criteria

1.  The Red Team Team Leader and every specialist exist in the registry with manifests, read-only credentials and tests.
2.  Gate 1 produced findings with proposed plan amendments for the current plan; amendments were applied and re-reviewed; no critical or high plan finding is open.
3.  Gate 2 runs after each phase, sends typed change requests to the authoring agent, and closes findings only after retest (and QA for high and critical).
4.  A seeded vulnerability in a plan and a seeded vulnerability in code are each found, routed, fixed and retested in a rehearsal.
5.  Red Team agents cannot modify code, the plan or their own findings' status; tested.
6.  The loop limit, escalation and exception expiry work.
7.  The Red Team Center shows real data, and the external penetration test is scheduled.
