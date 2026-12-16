# ADR 0007: Email authentication and sending baseline

Status: **Accepted under the owner's delegation.** Owner: bburish. Revisit before Phase 7 (mail) and before any production send.

## Context

Blueprint Part 34.4 requires SPF, DKIM and DMARC on every sending domain, moving to an enforcing policy, plus TLS reporting. It does not give record values, a rollout order, or pass/fail gates. Without those, the requirement cannot be tested. The pre-development audit (A-01) flagged this as a testable-detail gap.

## Decision

1. **Separate sending domains or subdomains** per identity, as Part 34.4 requires: `mail.` for staff, `agents.` for agent mail, `notify.` for product notifications, `news.` for marketing newsletters. Each has its own SPF, DKIM selector and DMARC record.
2. **SPF:** one `include:` per approved sending service. The record must resolve in 10 or fewer DNS lookups. Ends with `-all` once every sender is listed.
3. **DKIM:** RSA 2048-bit keys, rotated at least every 12 months. The selector is named by year, for example `ep2027a`, so old keys stay published until the old mail has expired.
4. **DMARC rollout** (each stage needs 14 days of clean aggregate reports before the next):
   - Stage 1: `p=none; rua=mailto:dmarc-reports@<domain>; pct=100`.
   - Stage 2: `p=quarantine; pct=25`, then `pct=100`.
   - Stage 3: `p=reject` with `adkim=s; aspf=s`.
   A stage is not advanced while any legitimate sender fails alignment.
5. **TLS:** publish `_mta-sts` policy in `enforce` mode and `_smtp._tls` TLS-RPT reports.
6. **Gate:** no production send from a domain until Stage 2 is reached and SPF and DKIM pass for every listed sender. A check script verifies this before the first send and on a schedule.
7. **Inbound:** SPF, DKIM and DMARC results are signals only (Part 34.5). They never authorize an account change on their own.

## Consequences

- Phase 7 has testable acceptance criteria: records resolve, DMARC stage matches the ADR, reports reviewed.
- Reaching `p=reject` takes at least about six weeks. Plan for it before launch.
- A DNS-provider or mail-provider change is a new ADR.

## Open

- Exact domain names depend on the owner's registered domain. Not chosen here.
- The concrete sending service is still a candidate (Part 34.3).
