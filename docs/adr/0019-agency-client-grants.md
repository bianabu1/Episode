# ADR 0019 — Agency-to-client grants (EP-0205)

Status: **Accepted (implementation in `database/migrations/0002_client_grants.sql`, pending independent retest).** Owner of the feature: episode-dev.

## Context

Agencies share a client account with client users. A client must see only one account of one agency, with an expiry, and must be able to refuse. Blueprint rules: no cross-agency reads, least privilege, and every change audited.

## Decision

1. **Table `client_grants`** holds one row per offer: agency org, client user, client account, granter, expiry, `accepted_at`, `revoked_at`. `expires_at` must be after `created_at`.
2. **Offer, then consent.** `grant_client_access` creates a pending row. Nothing is allowed until the client calls `accept_client_grant` on their own offer. This follows the invitation consent rule from ADR 0017 (RT-0008).
3. **Who can offer or revoke.** Only `organization_owner`, `organization_admin`, or `creative_manager` of the agency (`client_grant_manager`). Self-grants are refused. Expiry is capped at 365 days.
4. **Access check.** `client_access_allowed(token_hash, org, account)` returns true only for a live session whose user holds an accepted, unrevoked, unexpired grant for that org and account. Revocation and expiry take effect at once, since every check reads the database clock.
5. **Listing.** `auth_list_client_grants(token_hash)` shows the client's own live grants (pending or accepted). It does not expose agency internals.
6. **Least privilege.** `episode_app` has no direct grants on `client_grants`. Helpers are revoked from PUBLIC and not granted to `episode_app`. Every grant, accept, and revoke writes an audit entry through `client_grant_audit`.

## Options considered

- **Grant active immediately (no accept step).** Rejected. It skips client consent, the same gap RT-0008 closed for invitations.
- **Client-visible data in this task.** Deferred. Shared deliverables, comments, documents, and reports, and agency-only data such as margins, supplier rates, and staff records, need Phase 3 tables. Their visibility rules can only be tested once those tables exist.

## Consequences

- The client-side read rules are not yet enforced on any content table. Phase 3 must call `client_access_allowed` before every client-facing read.
- `client_grant_manager` reads `memberships`, which is FORCE RLS. Tests run as a superuser owner in PGlite, so the FORCE RLS path is not exercised. This is the same caveat as ADR 0016, to be verified on real Postgres under EP-0204.
- The auth wrappers (`packages/auth`) for client grants are not yet added. They come with the API work in Phase 3.

## Addendum: search_path hardening (RT-0010)

Review of `da62f81` found that definer functions set `search_path = public`. PostgreSQL then still searches the session's temp schema first, so a caller's temp `memberships` or `sessions` could shadow the real tables. All 20 definer functions (0001 and 0002) now set `search_path = public, pg_temp`, with `pg_temp` last so `public` wins. A regression test confirms the grant is refused when temp shadows exist, and it fails without the fix.

Also recorded as RT-0011 (LOW): under FORCE RLS, `client_grant_manager` can fail closed in production. This is deferred to real Postgres verification under EP-0204.
