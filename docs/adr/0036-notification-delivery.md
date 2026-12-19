# ADR 0036: Notification Preferences and Delivery

## Status

Accepted.

## Context

EP-0310 needs per-user notification preferences, delivery state, and email delivery through a provider adapter. No email provider is configured yet (EP-0009 credentials are outstanding). Failed delivery must be visible to the person it affects.

## Decision

- **In-app notifications are always on.** The `notifications` rows from EP-0308 are not controlled by preferences. Preferences only control email.
- **Email is opt-in per kind.** `notification_preferences` holds `(org_id, user_id, kind, email_enabled)`. With no row, email is off. This avoids mailing anyone before they choose to receive it.
- **Delivery rows are created by the database.** An AFTER INSERT trigger on `notifications` queues an `email` delivery only when the recipient has enabled email for that kind. The application cannot skip or invent a queued delivery.
- **Email content is generic.** The message contains only the kind and a link path. It never includes asset names, comment text, or other tenant content, so the provider never sees it.
- **The dispatcher works one org at a time.** `claim_email_deliveries` runs inside `withTenantContext` for one org, marks rows `sending`, and records `attempts`. A row stuck in `sending` for more than five minutes is reclaimed. Results go through `record_delivery_result`.
- **Retries are bounded.** After 5 failed attempts the delivery becomes `failed` and stops retrying.
- **Failures are visible to the recipient.** `list_notification_deliveries` returns only the caller's own deliveries, including failed ones and a bounded `last_error`. Provider error text is stored truncated to 200 characters and is never shown raw by the UI.
- **Provider boundary.** An `EmailSender` interface sits in `apps/api/src/notifications/`. Tests use an in-memory double. No real provider is wired.

## Known gaps

- **No real provider.** Sending is not verified end to end. This needs EP-0009 credentials and a deployed test environment (EP-0208).
- **Superuser-only verification.** Tests run on PGlite as superuser, so grants and FORCE RLS are not exercised, as with earlier phases.
- **Cascade deletes.** `notification_deliveries` cascades from `notifications`, which inherits the retention question already open for EP-0308.

## Consequences

- Migration `0013_notifications_delivery.sql` adds the two tables, the trigger, and SECURITY DEFINER functions.
- Preferences and failed-delivery visibility are enforced in SQL, not in the route layer.
