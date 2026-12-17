# ADR 0027: Fixed interface language, central wording and RTL content

## Status

Accepted under delegation (owner approved proceeding with recommended defaults).

## Context

EP-0303 needs one answer to three questions: which language the interface uses, where its wording lives, and how user content in right-to-left scripts is displayed without breaking the surrounding English interface. Blueprint Part 25.9 fixes the interface language. Localization of the interface is an open owner decision (blueprint 30.10).

## Decision

- The interface language is fixed to English. There is no language switcher and no translation layer. `apps/web/app/layout.tsx` sets `<html lang="en">`.
- All interface wording comes from one module, `apps/web/src/i18n/glossary.ts`. `t(key, params)` substitutes named `{placeholders}` and throws when a value is missing. Values are inserted whole, never concatenated, so word order can change per language later without touching components.
- Interface numbers, dates and currencies use `en-US` (`apps/web/src/i18n/format.ts`). Content formatting passes the content's own locale explicitly.
- Content renders through `ContentBlock` (`apps/web/src/components/content/ContentBlock.tsx`). A declared content locale sets direction (`ar`, `fa`, `he`, `ur` are rtl). Without a locale, the first strong character decides (Unicode rule P2, `apps/web/src/i18n/direction.ts`). `.ep-content` isolates the block with `unicode-bidi: isolate`.
- Font stacks are tokens in `design/tokens/scale.json` (`ep.font.family.latin|hebrew|arabic`). `components.css` selects the Hebrew or Arabic stack by `:lang()`.
- The shell's wording (surface titles, `Overview`, `Home`, the discard warning) moved to the glossary. Its values did not change.

## Consequences

- Only shell wording is migrated. Placeholder pages still contain hard-coded English. Move them to `t()` as they are built.
- Font coverage is chosen by reasoning, not tested on Windows or macOS devices. Verify on real devices before launch.
- `ContentBlock` sets `lang` only when a locale is given. Hebrew or Arabic text without a declared locale uses the Latin stack and relies on system font fallback.
- `formatCurrency` takes major units (12.50 means 12.50 USD). Confirm the convention against the budget model in EP-0306.
- The glossary is local to `apps/web`. It moves to a shared package with the status registry when the API consumes it (EP-0313).
- Localizing the interface later needs a new ADR and a change to the decision above.
