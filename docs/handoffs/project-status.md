# Handoff: Project status for owner review

Date: 2026-12-23
Author: Copilot
Phase / task ID: Project-wide status (not a task)
Branch / commit: feature/EP-0413-routing-engine / see git log for this commit

## Summary

The project is not finished. Of 184 ledger tasks (every task in `EPISODE_Build_Guide.md`), 35 are completed, 29 are in review, 4 are in progress, 8 are blocked and 108 are not started.

| Phase | Completed | In review | In progress | Blocked | Not started |
|---|---|---|---|---|---|
| 0 Discovery | 6 | 3 | 0 | 2 | 0 |
| 1 Foundation | 10 | 3 | 0 | 2 | 0 |
| 2 Identity | 6 | 0 | 3 | 2 | 0 |
| 3 Core SaaS | 13 | 11 | 0 | 1 | 0 |
| 4 Providers | 0 | 12 | 1 | 1 | 0 |
| 5 to 13 | 0 | 0 | 0 | 0 | 108 |

## Why it stops here

- **Phase 4 exit** needs EP-0408: one real provider verified end to end. The harness is built and offline-tested. The live run needs your sandbox key, model name and price.
- **Phase 5 and later** may not start before Phase 4 exit (build guide section 7). Phase 5's design is recorded as accepted in ADR 0060.
- **Gate G0** is approved. Review gates for in-review tasks are still yours.

## What you need to provide or decide

1. Sandbox key, model name and price for EP-0408 (unblocks Phase 4 exit).
2. Mail provider (EP-0111) for email verification (EP-0210).
3. Decisions in ADR 0059: merge and split, agency-to-client ownership transfer, invitation role templates.
4. Release-1 scenario marking (ADR 0061, EP-0010).
5. RT-0023: owner design for security-definer functions (ADR 0015).
6. Sign-offs on in-review tasks.
7. Access for EP-0208 (deployed test environment), EP-0009 (creative benchmark credentials), EP-0107 (branch protection).

## Verification state

- Full suite: 718 passing, 1 skipped (the live Anthropic test, which needs a key).
- Red Team gate: passes (no open critical or high findings).
- Dependency audit: zero vulnerabilities.
- Real PostgreSQL 16.16 suite: 10 passing.

## Next step

- Owner provides the items above. The next build step is EP-0408's live run, then Phase 4 exit review.
