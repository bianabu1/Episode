# Handoff: Frontend shell

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0105b (Phase 1, completed)
Branch / commit: feature/EP-0413-routing-engine / see git log for the EP-0105b commit

## Done

- Confirmed the four route groups in `apps/web/app/` each have their own layout: `(customer)`, `(studio-admin)`, `(client)`, `(platform-admin)`. Shared pages sit under `(shared)`.
- Confirmed `apps/web/proxy.ts` redirects unauthenticated requests and keeps the original path.
- Confirmed `apps/web/src/shell/nav.ts` has a separate nav entry per surface. The shared `WorkspaceShell` is only a layout primitive.
- Corrected the stale note that the browser smoke test had not run. EP-0109 has passing tests.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Typecheck | Pass | `npm run typecheck -w @episode/web` |
| Build | Pass (routes listed, proxy present) | `npm run build -w @episode/web` |
| E2E | 8 of 8 pass | `npm run test:e2e -w @episode/web` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Unit test run for the whole repo | Not rerun in this step | None (covered by the earlier 665/665 run) |

## Decisions made (and whether delegated)

- No code changes. The task was closed on evidence.

## Next step

- None for EP-0105b.
