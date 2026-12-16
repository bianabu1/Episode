# Requirements Traceability Matrix

Basis: keyword and heading search of `blueprint.md`. Status values:
- **Covered**: the blueprint states the requirement; section cited.
- **Partial**: mentioned, but no testable detail.
- **Missing**: not found.
- **Unverified**: needs a full read of the blueprint (Phase 1 of the audit prompt).

| Req | Requirement | Source | Blueprint section | Status | Gap ID |
|---|---|---|---|---|---|
| R-01 | Tenant isolation at the data layer | blueprint.md ~line 509, 597 | Part 9, 14 | Covered | — |
| R-02 | Row-level security for tenant data | ADR 0005; migration 0001 | Part 14 | Covered in code, tested with PGlite | — |
| R-03 | Permission matrix by role | ADR 0005 | Part 4 and ADR | Covered | — |
| R-04 | Password hashing and sessions | packages/auth | Part 8 | Covered in code | — |
| R-05 | Refunds and idempotency | blueprint grep | Parts 13, 35 | Covered (grep) | — |
| R-06 | Webhook signature verification | blueprint ~line 503 | Part 13 | Covered (grep) | — |
| R-07 | Prompt-injection defence | blueprint grep | Parts 9, 14 | Covered (grep) | — |
| R-08 | Budget limits for providers | blueprint grep | Part 12, 13 | Covered (grep) | — |
| R-09 | Credit ledger | blueprint ~line 1736 | Part 35 | Covered (grep) | — |
| R-10 | Money-movement approval | blueprint ~line 1737 | Part 35 | Covered (grep) | — |
| R-11 | Separate platform and customer agent identities | blueprint ~line 1761 | Part 26 | Covered (grep) | — |
| R-12 | Backup and recovery | blueprint grep | Part 31 | Partial: no restore drill spec | OPS-01 |
| R-13 | Retention and deletion | blueprint lines 2387–2390 | Part 31.6 | Partial: no data map | A-07 |
| R-14 | Email authentication (SPF, DKIM, DMARC) | blueprint.md 34.4 | Part 34.4 | Covered; detail in ADR 0007 | Implement in Phase 7 |
| R-15 | Signed URLs for private assets | blueprint.md 36.10 | Part 36.10 | Covered; detail in ADR 0008 | Implement in Phase 4 |
| R-16 | Provider integration matrix | blueprint ~line 3219 | `docs/integrations/` | Missing (draft created) | A-05 |
| R-17 | Consent for avatars and digital twins | Provider search | Part 12 | Partial | A-06 |
| R-18 | Visual identity tokens (motion, namespaces) | VI doc §2.9, §0.2 | — | Conflicting | G-013, G-014 |
| R-19 | Reflow / zoom standard | VI doc §2.6 vs §11 | — | Conflicting | G-015 |
| R-20 | Phase gates and approvals | Build Guide | Part 19, 38 | Covered | — |
| R-21 | Red Team review | blueprint Part 39 | Part 39 | Covered (structure only) | — |
| R-22 | Production router | blueprint Part 37 | Part 37 | Unverified (full read needed) | — |
| R-23 | Visual asset manager | blueprint Part 36 | Part 36 | Unverified (full read needed) | — |

## Coverage summary

- Covered: 15 of 23 (65%).
- Partial, conflicting, missing, or unverified: 8 of 23.
- Full blueprint read completed in a later pass (lines 1–3564). Earlier "sampled only" notes are superseded. Requirements from Parts 36 and 37 (R-22, R-23) are now read in full. Open decisions from Parts 30, 32, 33 and 35 are recorded as ADRs 0009–0012.
