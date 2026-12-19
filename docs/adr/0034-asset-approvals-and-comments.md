# ADR 0034: Asset Approvals and Comments

## Status

Accepted.

## Context

EP-0308 requires that approving one version of an asset does not approve another, that every decision is timestamped and attributed, and that comments and notifications stay inside the tenant. The database has no display-name column for users, so attribution uses user IDs.

## Decision

- **Decisions bind to a version.** `asset_version_reviews` rows reference `(asset_id, version)`. The latest decision for a version is read by that version only, so approving v2 does not approve v3.
- **Decisions and comments are append-only.** Triggers reject UPDATE and DELETE on both tables (SQLSTATE 42501). A later decision supersedes an earlier one by being appended.
- **Four-eyes applies to approval only.** An uploader cannot approve their own version (42501). Revision requests need an approver role but no separate reviewer. Approval also requires a clean scan (55000 otherwise).
- **Approver roles match campaigns.** Approval uses `campaign_role_can_approve` (owner, admin, creative manager, marketing manager).
- **Comments are a flat thread.** Any agency role can comment, bodies are 1–2000 characters, and each comment notifies the uploader.
- **Notifications hold no content.** A notification carries only kind, asset ID, version ID and timestamps. A guard trigger blocks DELETE and any change except the first `read_at`. Each user reads only their own notifications, and the first read time is kept.
- **Access follows ADR 0032.** Non-members get 404 on reads and 403 on writes. Client viewers are excluded from reviews and comments for now.
- **Attribution is by user ID.** Responses return `decidedBy`, `authorId` and `uploaderId` as IDs.

## Known gaps

- **No client review.** Clients cannot approve or comment. This needs a decision on client-facing review, recorded in a later ADR.
- **Notification delivery is not built.** Rows are only visible through the API. Delivery, preferences and failure visibility belong to EP-0310.
- **Superuser-only verification.** Tests run on PGlite as superuser, so grants and FORCE RLS are not exercised here, as with EP-0305 to EP-0307.

## Consequences

- The review and notification routes are not yet in the BFF allowlist. They must be added with the review UI.
