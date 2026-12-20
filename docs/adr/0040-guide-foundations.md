# ADR 0040: Guide Foundations Without AI

## Status

Accepted. These are recommended defaults. The owner has not yet confirmed them. The owner must review the nine articles before this ADR is final.

## Context

EP-0314 (build guide line 1050) needs the in-product guide to be grounded in the real screens, with no AI and no network calls. An article must not describe a control that does not exist, and a change to a screen must not leave its article silently out of date.

## Decision

- **Page-spec registry.** `docs/guide/page-specs.json` is the route inventory. It has one entry per `apps/web/app/**/page.tsx` route (nine in total). Each entry lists its controls, each with a `data-guide-id` that must appear literally in the source file named by the spec.
- **Spec hash.** `specHash` in `scripts/guide-check.mjs` hashes the canonical JSON of a spec. Each article's frontmatter stores `reviewedSpecHash`. When a spec changes without a matching article update, `guide:validate` fails.
- **Article frontmatter.** Each article in `docs/guide/articles/` has `id`, `version`, `reviewedSpecHash`, and `reviewedBy`. The `reviewedBy` value is currently a placeholder, `EP-0314 author (pending owner review)`. It is non-empty, so the check passes, but it is not an approval.
- **Validation.** `scripts/validate-guide.mjs` (run as `npm run guide:validate` and in the CI `verify` job) walks `apps/web/app`, derives routes, and checks specs, sources, and articles. It exits 1 on any error. `scripts/guide-check.mjs` is pure, so it is unit-tested in `apps/web/test/guide-check.test.ts`.
- **Control markers.** Interactive controls on the Settings and Campaigns screens carry `data-guide-id`. `Button` and `Input` spread extra props, so the attribute reaches the DOM.

## Deferred

- Help button, "Guide me" entry point, and static article search in the web app.
- The Guide service (EP-0511), including any AI or retrieval layer.

## Consequences

- Articles describe only controls that exist in source. Claims were checked against the panel source and the ADRs (for example, the login lockout: 10 failures in 15 minutes, locked for 15 minutes).
- Editing a page spec forces an article re-review. Editing article body text does not change the hash.
- The owner must review the articles and replace the `reviewedBy` placeholder with a named reviewer.
