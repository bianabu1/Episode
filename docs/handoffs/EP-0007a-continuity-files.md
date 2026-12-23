# Handoff: Continuity files and run prompts

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0007a (Phase 0, in_progress)
Branch / commit: feature/EP-0413-routing-engine / be3b126

## Done

- `last_checkpoint` added to `docs/schemas/plan.schema.json` (optional; required for in_progress, in_review and blocked tasks).
- `last_checkpoint` added to the 36 active tasks in `plan.json`.
- `docs/handoffs/TEMPLATE.md` exists.
- `EPISODE_Resume_Prompt.md` and `EPISODE_Master_Claude_Code_Activation_Prompt.md` are in the repository root.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Plan schema validation | Pass, 70 tasks, 1 gate | `npm run plan:validate` |
| Resume rehearsal (read-only fresh agent, resume prompt only) | Partial: it identified EP-0414 from the latest handoff, not this task | Session rehearsal, see Not done |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Interrupted-task recovery rehearsal with a deliberate interruption | Not performed. The read-only rehearsal showed the resume protocol does not say which task to resume when several tasks are `in_progress` (EP-0007a, EP-0105b, EP-0412) | Owner, for the disambiguation rule |
| Rule for choosing the interrupted task | Not defined in `EPISODE_Resume_Prompt.md` | Owner |

## Decisions made (and whether delegated)

- `last_checkpoint` holds a commit SHA or handoff path, or null when none exists. Owner chose this format and the active-task scope (delegated choice by the owner's answer).
- Four tasks with status `done` were changed to `completed` so the schema validates. Reversible.

## Next step

- Owner to choose how the resume prompt picks the interrupted task when several tasks are `in_progress`. Options: a single `active_task` pointer in `plan.json`, or a rule in the resume prompt.
- Then rerun the rehearsal and deliberately interrupt one task to test recovery.
