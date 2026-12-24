Task: Phase 5 agent runtime (EP-0509, EP-0507 continuation)        Branch: feature/EP-0413-routing-engine        Commit: d81353f
State: Phase 5 at a clean stop; several tasks in_review or in_progress, the rest blocked by inputs outside the code.

RESUME 2026-12-24T07:20+02:00. Ground truth at resume: tree clean at cf678e9, active_task null, no interrupted task, no CI remote, no leases. Verified two recent tasks (EP-0509, EP-0510) by re-running their tests: pass.

Done this session (each committed):
- c3c928c EP-0509: migration 0040 (redaction at any depth, incl. arrays), 0041 (agent_cost_summary for agency roles).
- 6d5cf54 EP-0509: migration 0042 (sweep_timed_out_runs, platform owner only). EP-0509 to in_review.
- d81353f EP-0507: migration 0043 (agent_tools append-only, register_agent_tool platform owner only). EP-0507 evidence updated.

Full suite at d81353f: 86 files passed, 1 skipped; 816 tests passed, 1 skipped (live Anthropic, needs key). One worker-teardown timeout warning on apps/api/test/notification-routes.test.ts; the file passes alone (8/8). Recorded as an unexplained warning, not a failure.

Not done (blocked or needs a decision):
- EP-0508: orchestrator does not call wait_for_approval. No runner exists yet to drive it.
- EP-0509a: prompt-injection suites through email and documents (no such paths); budget-overrun cases; trigger on model or prompt change.
- EP-0511: provider answer composer needs EP-0408 (provider credentials).
- EP-0512: cross-tenant and upload-injection cases need the tenant data path; release-gate score record not stored.
- EP-0507: publish_agent_version does not yet check allowed_tools against agent_tools.
- EP-0510: vector indexes and logs; platform worker credential.
- EP-0516, Phase 6 to 13: Phase 6 and later need the Phase 4 exit (EP-0408 live run). The owner's waiver covers Phase 5 only.

Next step: owner decision on whether the Phase 4 exit waiver extends to Phase 6 onward, and provision of EP-0408 credentials, EP-0111 mail domain, and the ADR 0059 and 0061 decisions.
Environment: dev only. PGlite in process; embedded PostgreSQL 16.16 (throwaway, free port) for real-postgres tests. No provider keys used. No production.
Risks and open questions: agent cost limit values are not in the guide (owner). Migrations 0035 and 0040 show that a corrective migration is the right fix for an applied migration.
Approvals pending: list in docs/handoffs/project-status.md.
