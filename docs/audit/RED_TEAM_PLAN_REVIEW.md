# Red Team Plan Review

Scope: analysis of documents only. No system was attacked and no test was run against a live service.

## Attack and failure scenarios

| # | Scenario | Likelihood | Impact | Current defence | Gap |
|---|---|---|---|---|---|
| RT-01 | A tenant reads another tenant's assets through a guessed or long-lived signed URL. | Medium | High | ADR 0008: 5-min TTL, bound to org and object | Acceptance tests in Phase 4 |
| RT-02 | A forged email sends a fake approval or password reset from the domain. | Medium | High | ADR 0007: DMARC reject path; Part 34.4 | DNS verification in Phase 7 |
| RT-03 | Prompt injection in uploaded content makes an agent spend budget or change permissions. | Medium | High | Blueprint Part 9 and 14 | Verify in full read |
| RT-04 | Provider webhook is replayed to double-credit a customer. | Medium | High | Idempotency and signatures (blueprint ~line 503) | Test once built |
| RT-05 | A user generates an avatar or voice of a person who has not consented. | Medium | High | Consent required by HeyGen and ElevenLabs | Product gate needed (A-06) |
| RT-06 | A loss of the database leaves no restorable backup. | Low | High | Named in blueprint | Restore drill needed (OPS-01) |
| RT-07 | Session token theft from logs. | Low | High | Tokens hashed; log redaction unverified | Verify in Phase 9 |
| RT-08 | Budget bypass by parallel job submission. | Medium | Medium | Budget limits named | Race-condition test needed |

## Proposed amendments

1. Done: signed URL policy in ADR 0008. (RT-01)
2. Done: email authentication rollout in ADR 0007. (RT-02)
3. Add a rule that the budget check and spend write happen in one transaction. (RT-08)
4. Add consent records as a required field before any avatar or voice render. (RT-05)
5. Add a monthly restore drill to the operations plan. (RT-06)

## Verdict

The plan is sound in structure. Amendments 1 and 2 are now written as ADRs 0007 and 0008. Phases 4 and 7 can start once their acceptance tests exist. Phase 5 stays blocked on provider evidence. Amendment 4 (consent record gate before render) is still open and must be built into the avatar and voice flows.
