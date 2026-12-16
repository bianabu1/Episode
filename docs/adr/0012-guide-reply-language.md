# ADR 0012: Guide Assistant reply language

Status: **Accepted under the owner's delegation** ("do the recommendation thing you think better"). Owner: bburish. Approver: bburish (delegated).

## Context

Blueprint Part 25.9 fixes the interface language to English, with no language switcher. Part 32 requires the Guide to reply in the user's language and to quote interface labels exactly. These two rules can look contradictory.

## Decision

- **Interface chrome stays English.** Labels, menus, emails, notifications and exports are English (Part 25.9).
- **Guide replies follow the user's message language** when the Guide model supports it. Guide replies are content, not interface.
- **Quoted interface labels stay in English**, exactly as they appear on screen, so the user can find them. The Guide may add a translation of the surrounding explanation but never a translated label.
- The Guide's knowledge articles are English. Replies in other languages are generated from them and are labeled as machine-generated.
- Languages are verified through the same per-language capability check as content (Part 29.5). Until then, the Guide replies in English and says so.

## Consequences

- No interface language setting is added.
- Guide language support is verified in Phase 3 testing with English, Hebrew and Arabic prompts.
