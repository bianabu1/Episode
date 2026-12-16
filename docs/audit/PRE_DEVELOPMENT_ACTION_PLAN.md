# Pre-Development Action Plan

| # | Action | Closes | Owner | Blocks | Status |
|---|---|---|---|---|---|
| 1 | Confirm written G0 approval | G-001 | Owner | Phase 1 start | Open |
| 2 | Specify SPF, DKIM, DMARC requirements in blueprint | A-01 | Owner and architect | Phase 7 | Open |
| 3 | Specify signed-URL controls in blueprint Part 36 | A-02 | Architect | Phase 4 | Open |
| 4 | Decide motion, namespace, and tier conflicts | G-013 to G-015 | Owner and design | UI phase | Open |
| 5 | Decide reflow standard | G-016 | Owner and design | UI phase | Open |
| 6 | Draft Provider Integration Matrix | A-05 | Engineering | Phase 5 | Drafted in `docs/integrations/` |
| 7 | Provide provider sandbox credentials | EP-0009 | Owner | Phase 5 | Blocked |
| 8 | Provide `DATABASE_URL` for PostgreSQL 16 | EP-0204 | Owner | Production DB | Blocked |
| 9 | Start Docker and confirm container build | AG-07 | Owner or engineering | Local full stack | Blocked |
| 10 | Confirm consent and licence policy for avatars and voice | A-06 | Owner and counsel | Phase 5 | Open |
| 11 | Confirm data map and retention with counsel | A-07 | Counsel | Phase 9 | Open |
| 12 | Run a full read of the blueprint | Audit Phase 1 | Engineering | Phase 1 | Open |
| 13 | Review ADR 0005 and 0006 individually | Delegated decisions | Owner | Production | Open |

Order: items 1, 4, and 5 gate Phase 1. Items 2 and 3 are closed by ADRs and now need implementation and acceptance tests. Items 6–11 run in parallel with the foundation work.
