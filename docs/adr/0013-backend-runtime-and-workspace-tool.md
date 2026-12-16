# ADR 0013 — Backend runtime, HTTP framework and workspace tool

Status: **Accepted under the owner's delegation** ("do the recommendation"). Owner: bburish. Approver: bburish (delegated). Review trigger: before the first production deployment, or if the runtime version policy changes.

## Context

ADR 0001 accepts Next.js for the web app but leaves the backend runtime open. ADR 0002 accepts the blueprint layout but leaves the workspace tool open. Phase 1 scaffolding already uses both, so the choice must be recorded before Phase 1 exit.

## Decision

1. **Backend runtime:** Node.js 22 LTS or newer, running TypeScript directly with native type stripping. Source files use `.ts` import paths. No transpile step is added for the API.
2. **HTTP framework:** Fastify 5. It is already in `apps/api`, and it supports request IDs, timeouts, lifecycle hooks and `inject()` for hermetic tests.
3. **Workspace tool:** npm workspaces. It needs no extra tool, and the lockfile is checked in. Turborepo is deferred until measured build times justify it.
4. **Web app:** Next.js, as ADR 0001 states. Its shell is built in a separate Phase 1 batch.

## Options considered

- Node with Fastify (chosen): no extra build step, small surface, strong test tooling.
- Node with Express: weaker typing and request-ID support out of the box.
- pnpm or Turborepo: more tooling than the current number of packages needs.

## Consequences

- Native TypeScript stripping has limits. Parameter properties and `enum` are not supported, so classes use explicit fields.
- CI pins Node 22 (see `.github/workflows/ci.yml`).
- Adding Turborepo later is a new ADR.
