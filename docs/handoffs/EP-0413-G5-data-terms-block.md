# Handoff: Data-use terms block for customer data (G5)

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0413, EP-0414 (in_review); closes implementation of EP-0005 gap G5
Branch / commit: feature/EP-0413-routing-engine / see git log for the G5 commit

## Done

- `apps/api/src/providers/routing.ts`:
  - `ModelEntry.dataTermsVerified` (absent or false means unverified).
  - `RoutingTask.customerData` (absent means true, so the task fails closed).
  - New reject reason `data_terms_unverified`.
  - Shared check `dataTermsReason`, used by routing and by the fallback chain.
- `apps/api/src/providers/fallback-chain.ts`: an unverified fallback provider is skipped before any submit, with the reason recorded in `skipped`. Previously the chain only checked capabilities, so it could have sent customer data to an unverified provider.
- Tests: three routing tests (unverified excluded, missing field treated as unverified, `customerData: false` exempt) and one fallback test (unverified fallback never submitted).

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Routing, model routing, fallback, decisions tests | 39 of 39 pass | `npx vitest run apps/api/test/model-routing.test.ts apps/api/test/routing-engine.test.ts apps/api/test/fallback-chain.test.ts apps/api/test/routing-decisions.test.ts` |
| API typecheck | Pass | `npm run typecheck -w @episode/api` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Any provider verified for customer data | EP-0412 has not verified any provider; all are unconfirmed. Until one is verified, no provider can serve customer data | Owner (approve EP-0412 items and verify terms) |
| Retention terms (not only data use) | The flag covers data-use terms only. Retention is not modelled | Owner |
| Live job path | No job service calls routing or fallback yet | EP-0403 follow-up |
| Owner acceptance of G5 | Boundary review requires owner approval | Owner |

## Decisions made (and whether delegated)

- Default is customer data (fail closed). A task must opt out with `customerData: false`. This follows the recommendation "block production use of unverified providers with customer data".
- Fixtures for verified models set `dataTermsVerified: true` explicitly, so existing tests keep their meaning.

## Next step

- Owner to approve EP-0412 and verify at least one provider's terms. Only then can that provider receive customer data.
