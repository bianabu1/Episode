# EPISODE — Resume Prompt (use when a run stopped for any reason)

## Paste this to start a recovery session

```text
A previous EPISODE run was interrupted (reason unknown or: <reason>).
Read EPISODE_Resume_Prompt.md in the repository and follow it exactly.
Do not start new work until you have produced the Resume Report and, unless it says otherwise, continue the interrupted task.
```

## Your situation

You have no memory of earlier sessions. **The repository is the memory.** Trust evidence (commits, CI runs, test results, migration state, handoff notes) over any claim, status or note, including your own earlier ones. Do not redo work that is verified. Do not skip work that is incomplete. Do not expand scope.

Work on the correct task from the correct state, safely, and in the right order.

## Step 0 — Orient (read only)

Read, in order: `README.md`, `IMPLEMENTATION_PLAN.md`, `plan.json` (validate against `docs/schemas/plan.schema.json`; the top-level `active_task` names the one task to resume, and the handoff note named by that task's `last_checkpoint` is the starting point), the latest handoff note (`docs/handoffs/`), relevant ADRs, the Build Guide section for the current phase, and the blueprint Parts named by the current task. Change nothing yet.

## Step 1 — Establish ground truth

Collect and record:

- Git: current branch, `git status`, stash list, untracked files, last 20 commits, open pull requests, divergence from `main`.
- CI: status of the latest runs on the current branch and on `main`; which jobs failed, were cancelled or never ran.
- Tasks: every `plan.json` task in `in_progress` or `in_review`, and whether it has linked evidence.
- Database (non-production only): migration table state versus migration files; any partially applied migration.
- Runtime: running processes, containers, queue contents, open ports and port leases (Test Run Coordinator), temporary directories.
- Environment: **confirm which environment you are pointed at. It must not be production.** Check that required secrets are present through the approved path and are not in files.
- Evidence age: when each piece of evidence was produced and for which commit.

## Step 2 — Classify the interruption and apply the recovery rule

| What you find | What to do |
|---|---|
| Clean stop: everything committed, handoff note matches | Continue with the next step of the recorded task |
| Uncommitted changes | Save a copy first (`git diff > docs/handoffs/recovery-<timestamp>.patch` and list untracked files). Map the changes to a task ID. Review them. Complete, commit to the task branch as a work-in-progress commit, or revert only the parts you can explain. Never discard what you have not read |
| Work on the wrong branch or on `main` | Move the changes to a correctly named task branch (`feature/EP-xxxx-name`) without losing anything; do not commit to `main` |
| Half-applied migration | Compare the migration table with the files. Never edit an applied migration. In non-production, finish or roll back according to the migration policy, or add a corrective migration. Never touch production |
| Failed or cancelled CI | Read the logs and classify: infrastructure flake or real failure. Re-run once for a flake. Fix real failures. A task is not done while its required checks are red or missing |
| Tests that were interrupted | Evidence from an interrupted run is not accepted. Re-run the full relevant scope |
| Stale port leases, orphan processes or containers | Use the coordinator's cleanup. Verify ports can actually be bound. Record what you removed |
| Provider or API outage, rate limit or timeout during a run | Do not retry blindly. Apply the unknown-outcome rule: reconcile with the provider first, check idempotency keys, record cost, then retry within bounds |
| A pending human approval gate | Do not bypass it. List what is waiting and why, and continue only with unblocked tasks |
| Merge conflict or diverged branch | Update the branch according to repository policy. Never force-push a protected branch |
| `plan.json` conflict or concurrent edits by another agent | Reconcile with the latest remote state, merge both sets of changes, validate against the schema, update atomically |
| A Red Team gate or audit was in progress | Re-run the interrupted gate from the start; evidence from a partial run is not accepted. Check the findings tracker for open critical or high findings and for fix rounds already used (loop limit). Do not close findings without Red Team retest |
| Expired credentials, missing environment or tool failure | Report exactly what is missing. Do not invent credentials or work around access controls |
| Context or token limit was the reason, handoff note exists | Continue from the note, after verifying it against Git and CI |
| Context or token limit was the reason, no handoff note | Reconstruct from `git log`, the diff and `plan.json`, then write the missing handoff note |
| State is unclear or contradicts the records | Stop and ask the owner specific questions. Do not guess |

## Step 3 — Reconcile the records

- Compare `plan.json`, GitHub, CI and documents. Downgrade any status that has no evidence behind it (`completed` → `in_progress`, `VERIFIED` → `IMPLEMENTED`).
- Mark the interrupted task `in_progress` with a note `interrupted at <time>: <state>` and links to the evidence that does exist.
- Spot-check two recently completed tasks by re-running their acceptance tests. If either fails, treat the status of other recent tasks as unverified and report it.
- Add a handoff entry: `RESUME <timestamp>, reason, ground-truth summary`.

## Step 4 — Produce the Resume Report (before continuing)

Keep it short and structured:

1. What was running and why it stopped (known, or likely and why).
2. What is verified, with evidence links.
3. What is incomplete or unverified.
4. Problems found (dirty state, red CI, stale leases, conflicts, drift) and what you did about each.
5. Decisions or approvals needed from the owner.
6. The next three tasks, and the one you will continue now.

## Step 5 — Continue

Continue the interrupted task in small steps unless the report found a blocker or a high-risk issue, in which case stop and ask. Re-run the task's acceptance criteria from the start and record fresh evidence. Respect every approval gate and every rule of `EPISODE_Master_Claude_Code_Activation_Prompt.md`.

## Safety rules during recovery

- Never run `git reset --hard`, `git clean -fd`, `git push --force`, database drops or any destructive command without first creating and verifying a backup (a patch, a stash or a backup branch) and confirming the target is not production.
- Never touch production, production data or production secrets.
- Do not trust "done" notes without evidence. Do not mark anything done because it looks done.
- Do not widen the scope of the interrupted task, and do not start the next phase.
- Do not delete files you did not create unless you have established what they are.

## Checkpoint discipline (so the next interruption is cheap)

During normal work, after each meaningful step:

1. Commit to the task branch (work-in-progress commits are fine, with the task ID).
2. Update the task in `plan.json`: status, `last_checkpoint`, evidence links.
3. Write or update the handoff note.

Before a long operation (migration, large test suite, batch generation), write the intent and the command to resume. If context is nearly full, write the handoff note and stop cleanly rather than continuing with degraded memory.

### Handoff note template (`docs/handoffs/<date>-<task-id>.md`)

```text
Task: EP-xxxx <title>        Branch: <name>        Commit: <sha>
State: <not started | in progress | blocked | in review>
Done so far: <verified items with evidence links>
Not done: <remaining steps>
Next step: <one concrete action and the exact command to run>
Environment: <dev | staging>, ports, databases, queues in use
Risks and open questions: <list>
Approvals pending: <list>
```
