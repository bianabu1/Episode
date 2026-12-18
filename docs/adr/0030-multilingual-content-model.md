# ADR 0030: Multilingual content model

## Status

Accepted under delegation (owner approved proceeding with recommended defaults).

## Context

EP-0304b needs content to carry its own language, separate from the fixed English interface (ADR 0027). Blueprint Part 29.5 requires language detection, the original text kept unchanged, a content language and target locales on content, a deliverable language on reports, and per-language glossaries and voice in the Brand Brain.

The campaign, series, episode and asset tables do not exist yet. They arrive in EP-0305 and EP-0306.

## Decision

- Shared schema lives in `apps/api/src/content-language/content-language.ts`:
  - Language tags must be canonical BCP-47 (`en-US`, not `en-us`). `und` and `x-` private tags are rejected.
  - `contentLanguageFieldsSchema` (strict) carries `contentLanguage` and `targetLocales` (max 12, unique). Later content tables reuse it.
  - `deliverableLanguageSchema` is the report language.
- Source text is captured once with `captureSourceText`. The original is frozen and never replaced. A declared language wins over detection. Detection is script-based and only a hint: Latin, Cyrillic and Han text cannot be identified by script, so the author must declare those languages.
- Working translations are separate records linked to the source by `sourceSha256`. They are `machine` or `human_reviewed`. `isSourceIntact` detects edits to the source.
- Text direction comes from the first strong letter (`textDirection`).
- Brand Brain gains four top-level facts: `contentLanguage`, `targetLocales`, `glossaries` (per language: preferred terms, do-not-translate, prohibited phrases; max 20 languages) and `languageVoices` (max 20). They are top-level for the same reason as the style facets (ADR 0029): the SQL stamps only top-level keys.

## Consequences

- Database columns for `content_language` and `target_locales` on campaigns, series, episodes and assets are deferred to EP-0305 and EP-0306. Those tasks must reuse `contentLanguageFieldsSchema`.
- Glossary and voice enforcement inside agents is not implemented. That belongs to the agent work in later phases.
- Hebrew, Arabic, Greek, Hangul and kana are detected reliably. Other scripts are not.
- The language facets are optional, so existing brand profiles remain valid.
