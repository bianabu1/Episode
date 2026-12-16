# Cross-Document Consistency Report

Precedence (from the audit prompt): blueprint > Build Guide > HTML spec. Visual Identity governs UI only.

| # | Topic | Document A | Document B | Conflict | Resolution | Gap ID |
|---|---|---|---|---|---|---|
| 1 | Blueprint version | Build Guide | `blueprint.md` v1.3 | Build Guide cites an older blueprint version. | Cite v1.3. | G-012 |
| 2 | Visual Identity blueprint version | VI doc | `blueprint.md` v1.3 | Same. | Cite v1.3. | G-012 |
| 3 | Motion durations | VI §2.9: 0, 120, 200, 320, 520 ms | Build Guide: not listed | Build Guide has no motion tokens. | Use VI values. | G-013 |
| 4 | Namespaces | VI §0.2 lists five | Build Guide lists four | Count mismatch. | Owner to decide. | G-014 |
| 5 | "Tier" | Build Guide §17.3: production tiers A/B/C | VI §1.2 and §18.4: UI tiers | Same word, two meanings. | Rename one set. | G-015 |
| 6 | Reflow | VI §2.6: 200% zoom | VI §11: 400% width | Different standards inside one doc. | Owner to decide. | G-016 |
| 7 | UI coverage | VI: component catalogue, screen registry, 19 Studio stages | Build Guide: not covered | Build Guide omits them. | Add to Build Guide. | G-017 |
| 8 | Provider list | Blueprint ~line 617–621 | HTML spec | HTML spec was not checked line by line. | Blueprint wins. | — |
| 9 | Build Guide phases vs blueprint Part 19 | Build Guide | Blueprint | Not compared in full. | Full comparison in Phase 1. | — |

Summary: 9 items. 7 have gap IDs. Items 8 and 9 are unverified.
