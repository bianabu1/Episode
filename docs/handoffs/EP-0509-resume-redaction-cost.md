Task: EP-0509 Execution records, replay and cost limits (continuation)        Branch: feature/EP-0413-routing-engine        Commit: see git log (commit after this note)
State: in progress

RESUME 2026-12-24T07:20+02:00. Reason: run stopped between Phase 5 slices. Ground truth: tree clean at cf678e9, plan.json active_task null, no in_progress task interrupted mid-edit, no red CI (no remote), no leases or processes. Spot-checked EP-0509 and EP-0510 acceptance tests: both pass.

Done so far (verified in this session):
- Migration 0040_recursive_redaction.sql: secret-looking keys are redacted at any depth, including inside arrays. Corrects 0035, which checked only top-level keys. Test: agent-execution.test.ts "redacts secret-looking keys at any depth".
- Migration 0041_agent_cost_summary.sql: agent_cost_summary(token, org) returns per-agent run count, total cost and escalated count. Agency roles only; granted to episode_app only. Test: "sums cost per agent for agency roles". Added to the real-PostgreSQL grant check.
- Evidence: agent-execution.test.ts 8/8 pass; real-postgres.test.ts passes; the two files together 19/19 (PGlite plus real PostgreSQL 16.16).

Not done: scheduled sweep that ends idle runs without an event (timeouts are enforced on the next event only). EP-0509 stays in_progress.

Next step: add a sweep function (platform-owner or worker role) that ends runs past timeout_seconds, with a test; then update EP-0508 by wiring wait_for_approval into the orchestrator.
Environment: dev only. PGlite in-process; embedded PostgreSQL 16.16 on a free port (throwaway). No provider keys used. No production.
Risks and open questions: cost limit values for agents are not in the guide (owner). Real-server suite is slow under full-suite load.
Approvals pending: owner decisions listed in docs/handoffs/project-status.md (EP-0111, EP-0408 credentials, ADR 0059/0061, RT-0023, sign-offs).
