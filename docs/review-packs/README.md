# Review packs (Section 5)

These packs prepare the human gates. They are not approvals. No pack is signed, and no gate is marked passed by this folder.
Each reviewer records their own decision in the pack's sign-off block and in plan.json. An agent never fills a sign-off block.

| Pack | Task | Gate | Existing source it draws on |
|---|---|---|---|
| 01-pre-development-audit.md | EP-0011 | Pre-development audit | docs/audit/PRE_DEVELOPMENT_AUDIT.md, PRE_DEVELOPMENT_ACTION_PLAN.md |
| 02-red-team-plan-gate1.md | EP-0012 | Red Team review, Gate 1 | docs/redteam/RULES_OF_ENGAGEMENT.md, RED_TEAM_PLAN_REVIEW.md, findings.json |
| 03-gap-correction-and-reaudit.md | EP-0013 | Correct gaps and re-audit | docs/discovery/04-gap-register.md, docs/audit/EP-0005-boundary-review.md |
| 04-red-team-before-production.md | EP-1218 | Code Red Team before production | docs/redteam/findings.json, docs/handoffs/G2-phase-4-redteam.md |
| 05-owner-decisions.md | several | Owner decisions that block design or release | docs/adr/0059, 0061, 0010 |
| 06-red-team-agent-team-design.md | EP-0516 | Design for the Red Team agent team (proposed ADR) | docs/adr/0060-agent-runtime-design.md |

Each pack lists what the reviewer must check, the evidence to inspect, and the sign-off block. Live counts in these packs were taken from plan.json on 2026-12-24: 35 completed, 98 in review, 17 in progress, 9 blocked, 25 not started.
