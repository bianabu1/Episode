# Red Team rules of engagement

Source of truth: `blueprint.md` Part 39 (Red Team loop) and Build Guide EP-0112 and EP-0113.

## Scope

The Red Team reviews each phase before its exit gate (Gate 2). It checks the plan, the code, the
configuration, and the CI pipeline. Each finding is recorded in [findings.json](./findings.json).

## Roles

- **Red Team reviewer**: may add findings and record retest results. May not change code, the plan,
  or the status of their own findings.
- **Owner**: the person or agent responsible for the fix. Fixes the finding and moves it to
  `fixed_pending_retest`.
- **Approver**: a person other than the owner. Approves exceptions.

Development agents may not edit or close findings. Closure requires a passing retest by someone other
than the owner. The tracker validator enforces this rule for closure and exceptions. Because the
validator can't tell who committed a change, edits to `docs/redteam/` also need review from someone
other than the owner. This is an open process gap (see the gap register).

## Finding fields

Each finding has: `id` (`RT-NNNN`), `gate`, `target`, `category`, `description`, `evidence`, `impact`,
`likelihood`, `severity`, `proposed_fix`, `required_tests`, `owner`, `status`, `exception`, `retest`.
The schema is [findings.schema.json](../schemas/findings.schema.json).

## Severity

- **critical**: exploitable now with severe impact (cross-tenant data access, auth bypass, secret
  exposure). Blocks phase exit.
- **high**: significant impact with a realistic path. Blocks phase exit.
- **medium**: limited impact or needs unusual preconditions. Tracked, does not block.
- **low**: hardening or hygiene. Tracked, does not block.

## Status and gate

- A finding is `closed` only with `retest.passed = true` by someone other than the owner.
- `accepted_exception` needs an approver other than the owner and an `expires` date. An expired
  exception counts as open.
- The phase-exit check (`npm run redteam:gate`) fails on any open critical or high finding, any
  invalid record, or any schema error. It runs in CI.

## Loop limit

The fix and retest loop runs at most 3 rounds (blueprint Part 39). If a finding is still open after
round 3, it escalates to the owner as a blocker.
