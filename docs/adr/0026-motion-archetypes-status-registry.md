# ADR 0026: Motion patterns, archetypes, concept catalogue and status registry

## Status

Accepted under delegation (owner approved proceeding with recommended defaults).

## Context

EP-0302a turns blueprint Part 30 into code: the twelve archetypes, motion rules, the concept-to-component map, and one status registry. These rules must be checkable by tests before feature screens depend on them.

## Decision

- `apps/web/src/status/registry.ts` is the single source for status labels, tones and glossary terms (18 keys across campaign, job, approval and agent). `Badge` takes a `status` key and reads its label and tone from the registry, so a status cannot render without a label.
- Tone and glyph pairs are fixed in `Badge`. Status is never conveyed by color alone.
- `apps/web/src/motion/patterns.ts` records each motion pattern with its tokens, reduced-motion behavior, and `autoStartMs`. Any autoplay longer than `AUTOPLAY_PAUSE_THRESHOLD_MS` (5000 ms) must be `pausable`.
- `apps/web/src/design/archetypes.ts` holds the twelve archetypes as data (purpose, density, motion).
- `apps/web/src/components/concepts.ts` maps each concept to one owner component. Concepts whose owner is not built are marked `planned`.
- Tests: `apps/web/test/status-registry.test.ts`, `motion-patterns.test.ts`, `concepts.test.ts`, and the Badge case in `ui-components.test.ts`.

## Consequences

- The archetype data does not include layout CSS or `PageFrame` components. Those are not built yet. Only `status-badge` is `built` in the concept catalogue.
- The status registry lives in `apps/web`. It moves to a shared package when the API consumes it (EP-0313), so DB constraints, API schemas and agent contracts can share it.
- The status label doubles as the glossary term. There is no translation layer until localization is decided (EP-0303).
