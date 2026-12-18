# ADR 0031: Client accounts and briefs

## Status

Accepted under delegation (owner approved proceeding with recommended defaults).

## Context

EP-0305 lets an agency hold client accounts, lets clients and agency staff submit briefs, and lets an agency turn a brief into a campaign. Blueprint Part 27.6 and the build guide require that clients see only client-visible fields, and that conversion is an auditable state change.

## Decision

- **Accounts and contacts.** A client account is a row in `client_accounts`. Client people get access through the existing grant flow (`grant_client_access` and `accept_client_grant`, ADR 0002). There is no separate contacts table, so one access model covers all client access.
- **Briefs.** A brief records `submitted_from` (`client` or `agency`), its original text and its content language (ADR 0030). The trigger `briefs_keep_source_trigger` makes the organization, account, submitter, source, title and language immutable after insert. Status moves only from `submitted` to `converted`, with `converted_at` set (CHECK constraint).
- **Visibility.** `list_briefs_client` never returns agency notes or the submitter. `list_briefs_agency` returns notes to agency members only. `client_viewer` cannot call any agency function.
- **Conversion.** `convert_brief_to_campaign` runs in one transaction: a conditional `UPDATE ... WHERE status = 'submitted'` (so a second conversion fails), the campaign insert (`brief_id` is UNIQUE), and the audit row `brief.converted`.
- **Authorization.** Every public function takes the session token hash and resolves the user from `sessions`. Helper functions are not granted to `episode_app`. All functions are `SECURITY DEFINER` with a fixed `search_path`, and EXECUTE is revoked from PUBLIC.
- **Tenant context in helpers.** Helpers that read the FORCE-RLS `memberships` table set `app.org_id` first. `agency_member_user` uses an explicit allowlist of the seven agency roles, so a future role is denied by default.
- **Account ownership.** The trigger `client_grants_account_in_org_trigger` refuses a grant whose UUID-shaped account does not belong to the granting organization (`client account not found`). This covers `grant_client_access` from 0002 without editing an applied migration. `submit_client_brief` repeats the check. Free-text grant accounts are unaffected.
- **Brief immutability.** `briefs_keep_source_trigger` also guards `agency_notes`. Status may move only from `submitted` to `converted`. `briefs_block_delete_trigger` blocks DELETE, so briefs are never removed.
- **Audit.** Writes go through `client_grant_audit` (ADR 0002). Actions are `client_account.created`, `brief.submitted` and `brief.converted`.

## Consequences

- `client_grant_audit` and `brand_profile_save` depend on the function owner bypassing RLS to write `audit_log`, which is FORCEd. This is an existing dependency and should be revisited when the connection roles are split (EP-0204).
- Tests run as a PGlite superuser, so grants and FORCE RLS are not exercised here. That gap is already known.
- Campaign language columns (`content_language`) are set on creation. Target locales and the rest of the campaign model belong to EP-0306.
