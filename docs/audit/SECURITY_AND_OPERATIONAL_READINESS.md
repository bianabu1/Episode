# Security and Operational Readiness

| Control | Status | Evidence | Gap |
|---|---|---|---|
| Passwords stored with a slow hash | Implemented | scrypt, N=16384, r=8, p=1 (packages/auth) | — |
| Sessions store only a hash | Implemented | SHA-256 of 32-byte token; 12 h TTL | — |
| Login does not reveal unknown emails | Implemented | Dummy hash for unknown emails | — |
| Tenant isolation in the database | Implemented, tested on PGlite | RLS with FORCE on `memberships` and `audit_log` | AG-01 |
| Input validation at the API boundary | Partial | Health and config only | Needed per route in Phase 3 |
| Email authentication (SPF, DKIM, DMARC) | Specified, not implemented | Part 34.4; ADR 0007 | Phase 7 |
| Signed URL controls | Specified, not implemented | Part 36.10; ADR 0008 | Phase 4 |
| Secrets out of code | Implemented | `.gitignore`, env-based config; no secrets in repo | — |
| Dependency scanning | Not configured | CI has typecheck and coverage only | Add `npm audit` to CI |
| Backup and restore | Named in blueprint | No runbook or restore drill | OPS-01 |
| Incident response | Named in blueprint | No runbook | OPS-02 |
| Logs without sensitive data | Not verified | No log redaction tests | Add in Phase 9 |

Summary: email and signed-URL controls are now specified (ADRs 0007 and 0008) but not implemented. Tenancy and password/session controls are implemented in the foundation code and tested with PGlite. No live system exists to test against.
