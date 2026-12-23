# ADR 0061 — Release-1 scenario marking (draft for owner confirmation)

Status: **Proposed draft. Not accepted.** EP-0010 stays blocked until the owner confirms the marking and the dependent decisions below. Drafted by applying ADR 0009's rule to the scenario families in build guide section 21.1. Owner: bburish. Confirm before Phase 3 exit.

## Rule applied (ADR 0009)

- **Release 1:** on the core path from brief to approved deliverable, export or report.
- **Later:** anything else, anything needing a provider or channel that has not passed the EP-0009 benchmark, and publishing to social channels until their connector has an ADR.
- No release-1 flow may depend on an undecided item. Items that depend on an undecided item are listed under "Depends on" and are not final.

## Proposed marking

| Scenario | Marking | Reason | Depends on |
| --- | --- | --- | --- |
| P1 owner alone | Release 1 | Core path, single owner | Sign-in and recovery decision |
| P2 small team | Release 1 | Core path with roles | Sign-in and recovery decision |
| P3 larger team, separated duties | Later | Needs approval chains beyond the first release | Seat and hierarchy model |
| P4 external professionals | Later | Needs external identity handling | Identity model for external people |
| P5 support contractors | Out | Support access uses the audited grant path (ADR 0021); no contractor role for release 1 | None |
| B1 solo founder (direct brand) | Release 1 | Core path | Sign-in decision |
| B2 small team (direct brand) | Release 1 | Core path | Sign-in decision |
| B3 brand with freelancers | Later | Needs freelancer access model | Identity model |
| B4 creator or influencer | Later | Likeness and consent rules (EP-0310 range) | Consent policy |
| B5 several brands, one payer | Later | Multi-organization billing | Billing model |
| B6 enterprise (SSO, security review) | Later | SSO tiers not decided | SSO decision |
| C1 solo agency | Release 1 | Core path | Organization verification rules |
| C2 small agency | Release 1 | Core path, client grants (ADR 0019) | Client data ownership decision |
| C3 large agency with studios | Later | Studio hierarchy (EP-0307) | Seat and hierarchy model |
| C4 white-label agency | Later | White-label scope not decided | White-label scope |
| C5a agency client, single approver | Release 1 | Core approval path | Client data ownership decision |
| C5b to C5d client with team, brands or chains | Later | Approval chains and multi-brand clients | Seat and hierarchy model |
| C6 client of several agencies | Later | Needs one identity in several organizations (active organization exists, ADR 0059) | Identity-across-organizations decision |
| C7 person in several organizations | Later | Same as C6 | Identity-across-organizations decision |
| C8 agency imports clients and assets | Later | Import scope not decided | Import scope decision |
| S1 mobile-only approver | Later | Mobile is Phase 13 | Mobile scope |
| S2 reseller or referral partner | Later | Reseller program not decided | Reseller program decision |
| S3 shared or role-based accounts | Out | Conflicts with per-person identity and audit | None |
| F1 demo request | Later | Pre-customer sales flow | Sales process |
| F2 self-serve trial | Release 1 only if trial policy is decided | Trial cap exists (EP-0316) | Trial policy and payment at sign-up |
| F3 sales-assisted setup | Later | Sales process | Sales process |
| F4 invite-only beta or waitlist | Later | Launch decision | Launch decision |
| F5 returning customer | Later | Follows F2 | F2 |
| G1 trial to paid | Release 1 only if F2 is | Follows F2 | F2 |
| G2 plan change | Later | Billing enabled after review (EP-0316) | Billing decision |
| G3 direct brand becomes agency | Later | Organization type change | Organization type model |
| G4 client leaves agency | Later | Client ownership model | Client data ownership decision |
| G5 client changes agency | Later | Client ownership model | Client data ownership decision |
| G6 ownership transfer | Release 1 | Built and audited (0028) | None |
| G7 merge or split | Out for release 1 | ADR 0059 | None |
| G8 suspension, cancellation, export, deletion | Release 1 for export and data requests | Data requests exist (0016) | Retention rule |
| G9 member joins, moves, leaves | Release 1 for join and role change | Invitation and role change exist (0001) | None |
| H1 platform agents | Later | Phase 5 | ADR 0060 |
| H2 customer-facing agents | Later | Phase 5 | ADR 0060 |
| H3 Guide Assistant | Later | Phase 3 guide foundations exist; assistant later | Guide Assistant design |
| H4 integrations, API keys, webhooks, OAuth | Later | No public route exists yet | Integration decisions |
| I1 first-time bootstrap | Release 1 | Operator need | None |
| I2 test and synthetic tenants | Release 1 | Engineering need | None |
| I3 owner emergency recovery | Later | Needs MFA decision and a documented human process | MFA and recovery decision |

## Owner decisions this draft depends on

Sign-in methods and recovery; organization verification rules; trial policy and payment at sign-up; who owns client data when an agency relationship ends; identity across several organizations; seat and hierarchy model; SSO tiers; white-label scope; import scope; reseller program; retention rule; release-1 scenario set itself.

## Consequences

- No scenario is marked release 1 in code or ledger until the owner confirms this table.
- EP-0010 remains blocked on that confirmation.
