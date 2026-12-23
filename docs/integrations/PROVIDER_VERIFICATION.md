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

## Item 11 research (data use and retention), read 2026-12-23

Source reading only, from official pages. This is not legal review and not verification. No provider is marked verified, so no provider can receive customer data (G5).

| Provider | Trains on inputs or outputs | Default retention | Zero retention option | DPA and regions | Source | Confidence |
|---|---|---|---|---|---|---|
| Anthropic API | No by default | Deleted within 30 days; exceptions for Files API, policy violations, legal holds | Yes, by agreement (plans not read) | DPA exists; regions not confirmed | privacy.claude.com articles 7996868 and 7996866; anthropic.com/legal/data-processing-addendum | High |
| OpenAI API | No unless opted in | Abuse logs up to 30 days; some endpoints keep state until deleted | ZDR and Modified Abuse Monitoring, subject to approval | Regions and DPA not confirmed | developers.openai.com/api/docs/guides/your-data | High |
| OpenAI Images API | No | 30 days abuse-monitoring retention | ZDR eligible for listed models only; flagged CSAM inputs kept for review | Not confirmed | developers.openai.com/api/docs/guides/your-data | High |
| Black Forest Labs (FLUX) | Yes by default (privacy policy), opt-out by email | Not stated | Not confirmed | Not confirmed; enterprise contracts excluded | bfl.ai/legal/privacy-policy | Medium |
| Google Veo, Gemini API | Unpaid quota: yes; paid: no | Paid: logs kept for a limited period; Veo videos 2 days (from a search snippet) | Not confirmed | Google processor terms; no region guarantee | aistudio.google.com/docs/terms | High (terms), medium (Veo figure) |
| Google Veo, Vertex AI | No without permission | Abuse-monitoring logging applies | Yes, by specific steps | Cloud Data Processing Addendum; regions not confirmed | docs.cloud.google.com/gemini/platform/resources/zero-data-retention | High |
| Runway | Not confirmed | Not confirmed | Not confirmed | Not confirmed (business agreements excluded in the privacy policy) | runway.com/privacy-policy (partly read) | Low |
| Kling | Not confirmed | Not confirmed | Not confirmed | Not confirmed | Pages returned 403 or a script page | Low |
| HeyGen | Not confirmed | Not confirmed | Not confirmed | Not confirmed | Pages returned 403 | Low |
| ElevenLabs | Not confirmed | Not confirmed | Not confirmed | Not confirmed | Pages returned 403 | Low |

Still to confirm by a person with browser access: Runway data retention section and API terms; BFL API terms and retention; OpenAI data residency guide and DPA; the Kling, HeyGen and ElevenLabs pages; Anthropic hosting regions and ZDR coverage; Google Vertex region list.

## Accessibility

No provider is confirmed accessible yet, so none is implemented. Acceptance requires that only accessible integrations are implemented. Routing uses only `active` registry entries with `documented` or `benchmarked` capabilities, so an unverified provider cannot be chosen by accident.
