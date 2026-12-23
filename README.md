# EPISODE

EPISODE is a multi-agent AI creative and marketing operating system. It is not an ERP or CRM.

## Status

**Phase 0 (discovery and documentation) — in review.** Application code exists for ledger tasks in Phases 1 to 4 (see [plan.json](plan.json)), built before gate G0 was recorded as approved. Written owner approval of G0 is still pending, and the Pre-Development Audit and Red Team review are required before Phase 1 is treated as approved (G0).

## Source of truth

Document precedence: `blueprint.md` (v1.3) > `EPISODE_Build_Guide.md` > `EPISODE_Master_End_to_End_Claude_Code_Specification.html`. The HTML spec's embedded blueprint is outdated.

## Documents

- [blueprint.md](blueprint.md): architecture and governance
- [EPISODE_Build_Guide.md](EPISODE_Build_Guide.md): phase tasks
- [docs/discovery/](docs/discovery/): inventory, capabilities, gaps
- [docs/adr/](docs/adr/): architecture decisions (all currently Proposed)
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) and [plan.json](plan.json): task status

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
