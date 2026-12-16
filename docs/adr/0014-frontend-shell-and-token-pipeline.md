# ADR 0014 — Frontend shell, Next 16 and design-token pipeline

Status: **Accepted under the owner's delegation** ("do the recommendation things", "do whatever you think better"). Owner: bburish. Approver: bburish (delegated). Review trigger: before the first production deployment, or when Next.js or the token source changes.

## Context

ADR 0001 accepts Next.js. The shell needs four route surfaces (customer, studio admin, platform admin, shared login) and a design-token pipeline (Visual Identity doc, section 2). Two toolchain problems came up during the build:

- Next 15 bundles `postcss@8.4.31`, which has high-severity advisories. A top-level npm `overrides` entry did not reach that nested copy, so `npm audit` stayed failing.
- `tsconfig.base.json` uses `module: NodeNext`, which breaks `next/server` resolution.

## Decision

1. **Next.js 16.5.x.** It removes the vulnerable nested `postcss` and `npm audit --omit=dev` reports 0 vulnerabilities.
2. **Route guard in `apps/web/proxy.ts`.** Next 16 deprecates the `middleware` filename, so the guard uses `proxy.ts` with an exported `proxy` function. It checks cookie presence only and redirects `/admin` and `/platform` to `/login`. It is a UX redirect, not authorization. Authorization is enforced by the API (blueprint Part 27).
3. **`apps/web` uses `moduleResolution: bundler`.** The base config stays `NodeNext` for the Node packages. The override is local to the web app.
4. **Token pipeline in `packages/design-tokens`.** Sources are `design/tokens/color.json` and `typography.json`, using the Visual Identity `ep.<category>.<role>` names. `npm run tokens:build` writes `apps/web/src/design/tokens.css` and `tokens.ts`. Dark is the `:root` default and light is `[data-theme="light"]`. Both files are generated and must not be hand-edited.
5. **Raw-value check.** `npm run tokens:check` fails on raw hex colors, `px` and `ms` values in `apps/web/app` and `apps/web/src`, excluding the generated `src/design` folder. This enforces blueprint Part 30.9. `rem` is allowed.

## Options considered

- Next 15 with an npm override for `postcss`: did not work (nested copy unaffected).
- Next 16 (chosen): clears the audit and uses the current proxy convention.
- Style Dictionary for tokens: more tooling than needed for two JSON sources. Revisit if token count or platform outputs grow.

## Consequences

- The `proxy.ts` guard is not a security boundary. Session validation and role checks must land in the API before any protected data is served.
- Brand values (typography families, palette) remain proposals under D-BRAND. ADR 0011 still needs explicit owner approval.
- `apps/web/src/design/**` is excluded from coverage because it is generated.
