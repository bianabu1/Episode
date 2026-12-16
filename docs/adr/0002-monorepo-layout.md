# ADR 0002 — Monorepo layout

Status: **Accepted** (owner approval given in session). Owner: bburish. Approver: bburish. Review date: _TBD_.

## Context

Blueprint §7.1 defines the layout: `apps/`, `packages/`, `infrastructure/`, `database/`, `tests/`, `docs/`, `.github/workflows/`. Do not create empty packages.

## Proposed decision

Adopt the blueprint layout. Choose the workspace tool (npm workspaces, pnpm, or Turborepo) in Phase 1, after ADR 0001 is accepted.

## Consequences

- Packages are created only when code exists in them.
- Shared contracts live in `packages/`.
