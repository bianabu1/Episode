# ADR 0001 — Application framework

Status: **Accepted** (owner approval given in session). Owner: bburish. Approver: bburish. Review date: _TBD_.

## Context

The blueprint names Next.js for the web app. The framework and backend runtime are not yet confirmed for the whole stack.

## Options

1. Next.js for web, with a Node.js backend service (proposed).
2. Separate SPA and API frameworks.
3. Another framework chosen by the owner.

## Proposed decision

Option 1: Next.js for the web app. Backend language and runtime are pending a separate decision in Phase 1 planning.

## Consequences

- One TypeScript toolchain for web and shared packages.
- Backend runtime must be confirmed before scaffolding.
