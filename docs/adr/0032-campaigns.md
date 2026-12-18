# ADR 0032: Campaigns

## Status

Accepted under delegation (owner approved proceeding with recommended defaults). Two questions remain open for the owner (see Consequences).

## Context

EP-0306 turns a converted brief into a managed campaign: objective, strategy, platforms, budget, dates, an owner, and an approval step. Blueprint Part 29.5 and the build guide require that a campaign can be approved only by someone other than the person who requested review, and that every change is auditable.

## Decision

- **Lifecycle.** `status` takes six values: `draft`, `in_review`, `approved`, `active`, `paused`, `completed`. `transition_campaign` allows only these moves: `draft` to `in_review`, `in_review` to `draft` or `approved`, `approved` to `active`, `active` to `paused` or `completed`, `paused` to `active` or `completed`. Any other move fails with `22023`.
- **Four-eyes approval.** The approver must not be the user who requested review (`review_requested_by`). A refusal fails with `42501`. This applies to single-person agencies too, so they cannot self-approve.
- **Editing.** `update_campaign` requires `expected_version` and fails with `P0409` on mismatch, so concurrent edits cannot overwrite each other. Completed campaigns are read-only (`55000`). Content changes to a campaign that is `in_review` or `approved` reset it to `draft`, including budget changes. A save with no changes keeps the approval.
- **Owner.** The owner must be an agency member (seven allowlisted roles, as in ADR 0031). A new campaign defaults its owner to its creator.
- **Immutable identity.** A trigger blocks changes to `org_id`, `account_id`, `brief_id`, `created_by` and `created_at`. Campaigns are never deleted through the API.
- **Authorization.** As in ADR 0031, every public function takes the session token hash, resolves the user from `sessions`, and reads `memberships` after setting `app.org_id`. Helpers are not granted to `episode_app`. Public functions are `SECURITY DEFINER` with a fixed `search_path`, and EXECUTE is revoked from PUBLIC.
- **Validation.** Zod schemas in `campaign-schema.ts` check platforms (10-value allowlist, at most 10 entries, deduplicated), currency (three uppercase letters), budget (whole cents, 0 to 1e11), dates (real calendar dates, end not before start), and content language (ADR 0030).
- **Audit.** Each write goes through `client_grant_audit` (ADR 0002), with the actions `campaign.created`, `campaign.updated` and `campaign.status_changed` (the detail is `from->to`).

- **HTTP routes.** Under `/organizations/:orgId/campaigns`: list, create, get, patch, and `POST /:campaignId/transitions`. Each route runs behind the session guard and hashes the cookie with `hashToken`. Malformed IDs return 404. Bodies use strict Zod schemas, so unknown keys (including `status`) return 400. The account is fixed at creation and is not accepted on update.
- **Error mapping.** A read by a non-member returns 404 (`42501` is hidden), so the existence of a campaign is not revealed. A write by a non-member or a four-eyes refusal returns 403. `P0002` returns 404, `P0409` returns 409 `version_conflict`, `55000` returns 409 `read_only`, and `22023` returns 422 `invalid_request`.

## Consequences

- Owner decisions (approved): four-eyes approval applies to single-person agencies too. Edits to `active` or `paused` campaigns keep their status and bump the version. Only content changes to `in_review` or `approved` campaigns reset the status.
- Owner decisions (approved): reads map SQLSTATE `42501` to 404 and writes map it to 403.
- Owner decisions (approved): the create form defaults `budgetCurrency` to `USD` and `contentLanguage` to `en`, and both are editable.
- `GET /organizations/:orgId/accounts` (in `apps/api/src/briefs/account-routes.ts`) lists client accounts for agency members only. Non-members get 404. The BFF allowlist permits it. Limitation: the create form still takes a raw account UUID until an account picker is wired to this route.
- `client_grant_audit` depends on the RLS bypass noted in ADR 0031. Tests run as a PGlite superuser, so grants and FORCE RLS are not exercised here.
- The campaign UI is built in `apps/web/src/campaigns/` and routed at `/campaigns` and `/campaigns/[id]`. It uses the BFF allowlist in `apps/web/src/lib/api-proxy.ts`.
- Limitation: the create form uses the first organization returned by `/organizations`. The shell switcher is still local-only.
