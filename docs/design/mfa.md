# MFA design (EP-0209 follow-up)

Status: design only. The second-factor provider is an open owner decision (ADR 0059 covers identity lifecycle decisions).

## Goal

Require a second factor for staff and platform sign-in, and offer it to customers. Recovery must not weaken the factor.

## Options for the second factor (owner decision)

| Option | Notes |
| --- | --- |
| TOTP (authenticator app) | No third party and no message cost. Needs a secret stored encrypted per user, and a replay check for the last used time step. |
| Email one-time code | Depends on the mail sender (`docs/design/mail-sender.md`). Weaker than TOTP if the mailbox is compromised. |
| WebAuthn passkeys | Strongest. More UI and recovery work. |

No option is chosen in this document.

## Required behaviour, whichever option is chosen

- Staff and platform users must enrol before using elevated access.
- Recovery codes are shown once, stored hashed, and each works once.
- Failed attempts are rate-limited per account.
- Re-authentication for platform actions (the `reauthenticated_at` check in `platform_resolve_session`) uses the same factor.
- Every enrolment, removal and recovery writes an audit event.

## Open items

- Choice of factor (owner).
- Recovery process for a lost device (owner, with support).
- Whether customers get the factor at launch or later.
