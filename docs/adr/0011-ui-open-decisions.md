# ADR 0011: Defaults for Part 30.10 open UI decisions

Status: **Accepted**. Owner: bburish. Approved explicitly by bburish on 2026-12-17 through the decision form, which included the brand direction defaults in row 4.

## Decisions

| Decision (Part 30.10) | Default | Revisit before |
|---|---|---|
| Agent identity style | Abstract glyph system with department colors, rendered from the agent registry record. Text label always shown with the glyph. | Design system v1 |
| Agency white-label of client workspaces | None in v1. Later: logo and accent color within contrast limits. | Agency workspace phase |
| Motion library and render engine | Not chosen. Decide by measured performance and accessibility support in a Phase 5 spike. CSS transforms and opacity first. | Phase 5 |
| Brand direction of the product (palette, type, tone) | Owner must approve proposed defaults from Part 25 and the Visual Identity document. Not decided by this ADR. | Design system v1 |
| Future interface localization | Stay single-language (English). All copy lives in one message catalogue so localization can be added later without refactoring. | Not scheduled |

## Consequences

- Components read agent identity from the registry, not from hard-coded assets.
- The motion library is not added to `package.json` before the Phase 5 spike ADR exists.
