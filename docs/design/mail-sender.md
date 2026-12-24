# Mail sender design (EP-0111)

Status: design only. EP-0111 stays blocked until a mail domain and a sending provider are chosen by the owner.

## Goal

Send transactional mail (sign-in, invitations, delivery notices) through one port, so the application code does not depend on a provider.

## Interface

- `MailSender.send(message)` takes `{ to, subject, text, html?, idempotencyKey }`.
- Returns `{ status: 'accepted' | 'rejected' | 'deferred', providerMessageId? }`.
- The idempotency key stops a retried request from sending the same mail twice.
- Addresses and bodies are validated before they reach the port. Logs record the message id and status, never the body or the address.

## Test double

A fake transport records each message in memory and can be set to reject or defer. Unit tests use it. No test sends real mail.

## Domain authentication options (owner decision)

| Option | What it gives | What it needs |
| --- | --- | --- |
| SPF | Authorizes the sending servers for the domain | One DNS TXT record |
| DKIM | Signs each message with a domain key | DNS key record, key rotation plan |
| DMARC | Tells receivers what to do with failures and where to send reports | DNS TXT record; start with `p=none` and move to enforcement after reports are clean |

Recommendation for review: all three, with DMARC starting at `p=none`. The owner confirms the domain and the reporting address.

## Open items

- Choice of sending provider (not chosen).
- Bounce and complaint handling (suppression list design).
- Whether sign-in codes go by mail at all, or only through the MFA design in `docs/design/mfa.md`.
