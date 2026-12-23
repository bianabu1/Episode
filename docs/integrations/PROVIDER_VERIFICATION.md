# Provider Verification (EP-0412)

Status: **All items unconfirmed.** No official source has been fetched yet. Every value comes from the draft in [PROVIDER_INTEGRATION_MATRIX.md](./PROVIDER_INTEGRATION_MATRIX.md) or its audit snippets. Do not route to a provider until its column has a confirmed source and date for the items the routing engine needs (price, unit, limits, consent, regions).

## Verification items

The build guide asks for 13 items per provider. The list below is a proposal and needs owner sign-off.

| # | Item | What to record |
|---|---|---|
| 1 | Price source | Official pricing URL and the date it was read |
| 2 | Price unit | What one billable unit is (token, second, minute, image, character, credit) |
| 3 | Price version | Effective date of the price; stored as `priceVersion` on the registry entry |
| 4 | Rate limits | Requests or units per minute and per day |
| 5 | Concurrency | Maximum parallel jobs per account or plan |
| 6 | Output limits | Maximum duration, resolution, or file size per job |
| 7 | Latency | Documented or measured p50 and p95 job start and completion times |
| 8 | Availability | Published SLA or status-page history |
| 9 | Capability claims | Each claim with provenance: `documented`, `benchmarked`, or `test_double` |
| 10 | Commercial use | Which plans allow commercial use of outputs |
| 11 | Data use | Retention period and whether inputs or outputs train models |
| 12 | Consent | Whether avatar or voice rendering needs a stored consent record |
| 13 | Regions | Hosting regions and data-residency options |

## Matrix

Legend: `unconfirmed` means no official source has been checked.

| # | Item | Anthropic | OpenAI | OpenAI Images | FLUX | Google Veo | Runway | Kling | HeyGen | ElevenLabs |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Price source | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 2 | Price unit | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 3 | Price version | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 4 | Rate limits | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 5 | Concurrency | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 6 | Output limits | n/a | n/a | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 7 | Latency | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 8 | Availability | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 9 | Capability claims | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 10 | Commercial use | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 11 | Data use | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |
| 12 | Consent | n/a | n/a | n/a | n/a | n/a | n/a | n/a | required | required for cloning |
| 13 | Regions | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed | unconfirmed |

`n/a` means the item does not apply to that capability. Item 12 is already known from the draft matrix (HeyGen consent is required; ElevenLabs needs consent only for cloning). The rest still need sources.

## Accessibility

No provider is confirmed accessible yet, so none is implemented. Acceptance requires that only accessible integrations are implemented. Routing uses only `active` registry entries with `documented` or `benchmarked` capabilities, so an unverified provider cannot be chosen by accident.
