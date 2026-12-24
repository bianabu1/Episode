# EPISODE

EPISODE is a multi-agent AI creative and marketing operating system. It is not an ERP or CRM.

## Status

**Phase 0 (discovery and documentation) — in review.** Gate G0 was approved in writing by the owner on 2026-12-23 for the recommendations in [docs/handoffs/G0-readiness.md](docs/handoffs/G0-readiness.md). Work on code for ledger tasks in Phases 1 to 4 (see [plan.json](plan.json)) was built before that approval. Items the owner has not decided are listed in the handoff, including EP-0009 credentials, client revoke and EP-0412 provider verification.

## Source of truth

Document precedence: `blueprint.md` (v1.3) > `EPISODE_Build_Guide.md` > `EPISODE_Master_End_to_End_Claude_Code_Specification.html`. The HTML spec's embedded blueprint is outdated.

## Documents

- [blueprint.md](blueprint.md): architecture and governance
- [EPISODE_Build_Guide.md](EPISODE_Build_Guide.md): phase tasks
- [docs/discovery/](docs/discovery/): inventory, capabilities, gaps
- [docs/adr/](docs/adr/): architecture decisions (all currently Proposed)
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) and [plan.json](plan.json): task status
- [docs/review-packs/](docs/review-packs/): prepared human-gate review packs (not approved; sign-off blocks are blank)
- [docs/design/](docs/design/): mail sender and MFA design options (owner decisions still open)
- [docs/handoffs/phase4-exit-checklist.md](docs/handoffs/phase4-exit-checklist.md): what the owed EP-0408 live provider run needs

Recent offline modules, all with tests and no live provider or payment calls: the publish queue (migration 0052), the agent run loop (`apps/api/src/agents/run-loop.ts`), the guide composer (`apps/api/src/guide/composer.ts`), platform finance inputs (`apps/api/src/billing/platform-finance.ts`), and a finance data source for the web screens (`apps/web/src/data/`). Most other web screens still use stub data.

## Quickstart

Not available yet. Phase 1 defines the setup, environment variables, and test commands.

## Running tests

Run from the repository root. No database server, Docker, or credentials are needed. Database tests use in-process PostgreSQL (PGlite).

```
npm ci
npm run typecheck
npx vitest run --coverage
```

Packages: `config`, `permissions`, `db` (migrations, tenant context, audit), `auth` (passwords, sessions, memberships), and `apps/api` (health endpoints).

## Environment variables

None defined yet. Phase 1 creates `.env.example`.

## CI/CD

Not available yet. Phase 1 creates the GitHub Actions workflows.
