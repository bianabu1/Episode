# Architecture Gap Analysis

| Gap | Area | Description | Impact | Proposed fix | Phase |
|---|---|---|---|---|---|
| AG-01 | Database | Production requires a real PostgreSQL with RLS. Only in-process PGlite has been tested. | Policies may behave differently under a server role. | Run the migration against PostgreSQL 16 once a `DATABASE_URL` exists. | EP-0204 (blocked) |
| AG-02 | Database | `sessions` and `users` are not tenant-scoped. | Correct by design, but cross-tenant reads need review. | Document in ADR 0005; add a test. | Phase 3 |
| AG-03 | Auth | Email verification and password reset are not designed. | Account recovery cannot be built. | Add to Phase 1 scope. | Phase 1 |
| AG-04 | Storage | Signed URLs need implementing and testing. Rules are set by ADR 0008. | Private asset leakage risk until implemented. | Implement the ADR 0008 acceptance tests. | Phase 4 |
| AG-05 | Providers | No provider adapter contract or sandbox. | Cannot verify cost, latency, or failure modes. | Draft integration matrix; benchmark after credentials. | Phase 5 (EP-0009) |
| AG-06 | Runtime | Port coordination between concurrent workers not verified. | Parallel workers may collide. | Two-worker test with evidence (EP-0108). | Phase 2 |
| AG-07 | Deployment | No Dockerfile, compose file, or container build. | Cannot run the full stack locally. | Deferred until Docker is running. | Phase 2 |
| AG-08 | Observability | Audit log exists in the DB; no log shipping, metrics, or alerting. | Incidents would be hard to detect. | Add to Phase 9. | Phase 9 |

Summary: 8 gaps. 1 is blocked on credentials, 1 on Docker, 1 on a second worker.
