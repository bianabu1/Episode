# Provider Integration Matrix (draft)

Status: **Draft.** No provider has been called. Values come from the search snippets in `docs/audit/PROVIDER_TECHNICAL_VALIDATION.md`. Each must be confirmed in the sandbox (EP-0009) before use. The per-provider verification status (13 items) is tracked in [PROVIDER_VERIFICATION.md](./PROVIDER_VERIFICATION.md).

| Capability | Provider | Role | Consent gate | Budget unit | Commercial-use check | Status |
|---|---|---|---|---|---|---|
| LLM | Anthropic / OpenAI | Text generation and agents | — | Tokens | Per plan | Candidate |
| Still images | OpenAI Images / FLUX | Image generation | — | Per image | Per plan | Candidate |
| Video | Google Veo | Video generation | — | Per second | Per plan | Candidate |
| Video | Runway | Video generation | — | Credits | Per plan | Candidate |
| Video | Kling | Video generation | — | Units | Per plan | Candidate |
| Avatar | HeyGen | Talking avatar | Required (`consent_status`) | Per minute, pay-as-you-go | Per plan | Candidate |
| Voice | ElevenLabs | Speech and voice | Required for cloning | Characters | Paid plans only | Candidate |

## Rules for every adapter

1. Read the price or credit cost before the job runs, and reject jobs that exceed the budget.
2. Store the provider's job ID and cost on the job record.
3. Treat webhooks as untrusted until the signature is verified and the event ID is recorded (idempotency).
4. Do not send tenant data to a provider beyond what the job needs.
5. Gate avatar and voice rendering on a stored consent record.

## Open items

- Sandbox credentials: owner (EP-0009).
- Commercial terms for each provider: counsel.
- Confirmed rate limits and concurrency: sandbox test.
