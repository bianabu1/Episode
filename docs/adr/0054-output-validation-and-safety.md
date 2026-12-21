# ADR 0054: Output validation and safety

Status: Accepted (partial, EP-0406)

## Context

Generated media comes from third-party providers and can be malformed, the wrong format or length, or unsafe. A rejected output must stay reviewable, and generated text must never change the policy that governs it.

## Decision

1. **Check bytes before acceptance.** `checkOutput` in `apps/api/src/providers/output-checks.ts` runs format (magic-byte), non-empty, size, and duration checks. It collects every failing reason instead of stopping at the first.
2. **Fail closed on safety.** A required content-safety check that is missing, or that throws, becomes a quarantine reason (`safety_check_unavailable` or `safety_check_failed`). It never becomes acceptance.
3. **Quarantine, don't discard.** `acceptOrQuarantine` stores rejected bytes with their reasons through a `QuarantinePort`. The caller gets a `quarantineId`.
4. **Generated content is data.** The decision depends only on the policy, the measured output, and the safety port's verdict. Text inside an output is never read as an instruction.

## Not built yet

- Durable quarantine table with RLS on `app.org_id`, and a review workflow.
- Real media parsing: duration is supplied by the caller, and format detection is a magic-byte check only.
- Choice of content-safety vendor. Depends on the provider decision (EP-0408, EP-0412).
- Alerting when outputs are quarantined.

## Consequences

- Any output that is not accepted is kept in quarantine with reasons.
- A production policy that requires safety cannot accept output until a safety port is wired in.
