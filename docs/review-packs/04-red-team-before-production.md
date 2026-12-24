# Pack 04: Code Red Team before production (EP-1218)

Status: prepared for the Red Team lead. Not scheduled. Production is not approved, and this pack does not approve it.

## Purpose
Test the built system against an attacker before any production release. This runs after the Gate 1 plan (pack 02) and after the
re-audit (pack 03).

## Preconditions the pack checks
- Real PostgreSQL suite green on the target commit.
- Every review-pack gate above it is signed by the human reviewer.
- At least one provider has passed verification (EP-0408). Without that, the production path cannot route customer data (gap G5).
- The environment is separated: development, staging and production configuration come from EP-1201.

## Test areas
1. Authentication and sessions: login abuse limits, session revocation, MFA (not yet built; record as an open risk).
2. Authorization: negative access cases across every tenant function, and platform break-glass.
3. Data handling: deletion across stores (EP-1211) and mail retention (EP-1116).
4. Money: no spend without a reservation; the failure policy matrix must be approved before testing its outcomes (pack 05).
5. Agents: tool policy, approval gates, prompt-injection through uploads and mail (not yet built; record as an open risk).
6. Operations: backup restore against the manifest (EP-1205) and the incident drill (EP-1213).

## Known open risks at the time of writing
- Mail and mailbox provisioning are not built (EP-0111, EP-0211, EP-0515).
- Provider data terms are unverified, so customer data cannot be routed to any provider.
- The payment path is not built (EP-0901, EP-0902).

## Findings handling
Findings go to docs/redteam/findings.json. A critical or high finding blocks production. Only a retest by the Red Team may close one.

## Sign-off
Red Team lead: ____________________   Date: __________   Production readiness (ready / not ready): __________
Owner: ____________________   Date: __________
