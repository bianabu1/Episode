# ADR 0046: Image Analysis Blocked on Provider Data-Use Terms

## Status

Accepted. This is a recommended default. The owner has not yet confirmed it.

## Context

EP-0319 (build guide line 1225) adds optional image analysis with review. Its acceptance criteria require two things:

- Analysis never overwrites customer-provided metadata, proven by a test.
- The provider's data-use terms are verified before any customer image is sent.

Blueprint Part 36.6 makes vision analysis optional per organization and per upload. Blueprint Part 12.1 requires the data-use check before any customer image reaches a provider.

The current state of the provider work:

- `docs/integrations/PROVIDER_INTEGRATION_MATRIX.md` lists LLM, image generation, video, avatar, and voice candidates. It has no vision or image-analysis candidate.
- No provider has been called. The matrix is a draft, and its values are unverified.
- EP-0009 (provider benchmark and sandbox credentials) is blocked on owner-supplied credentials.
- ADR 0006 states that the concrete provider is chosen by EP-0009.

## Decision

- **EP-0319 is blocked.** No customer image is sent to any provider, and no vision adapter is built against a live service.
- **No fake-provider pipeline is built for this step.** A fake would only show the interface shape. It cannot show the data-use terms, which is the actual gate.
- **Unblock condition:** a vision-capable provider is added to the matrix, its data-use and no-training terms are recorded with the source and date, and the owner confirms it. After that, EP-0319 can be built against the adapter boundary, following the email-sender pattern in `apps/api/src/notifications/email-sender.ts`.
- **Non-provider work is not started.** The review model would depend on an analysis record that has no producer yet, so building it now would be speculative.

## Consequences

- Customer images stay out of any third-party system. This matches the blueprint's data-use rules.
- Phase 6 image work that depends on a vision provider is also blocked until the terms are verified.
- The matrix needs a vision row before EP-0319 can start.
