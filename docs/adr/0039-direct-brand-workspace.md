# ADR 0039: Direct Brand Workspace

## Status

Accepted. These are recommended defaults. The owner has not yet confirmed them.

## Context

EP-0313 (build guide line 262; blueprint §27.6 and §27.7) lets a brand run its own workspace without an agency in front of it. Its acceptance criteria require a direct brand to reach an approved asset without agency-only screens, and the workflow must not expose agency-only routes.

## Decision

- **Workspace kind.** `organizations.workspace_kind` is `agency` (default) or `direct_brand`. Existing organizations keep `agency`, so their four-eyes behavior is unchanged.
- **Self-approval.** `organizations.self_approval_allowed` is set from the kind at creation (`true` for `direct_brand`, `false` for `agency`). `record_asset_review` skips the uploader check only when the flag is true. The four-eyes rule still applies to every agency organization.
- **Roles.** No new roles. The brand owner maps to `organization_owner`. The brand editor maps to `creative_manager`. A viewer role is deferred until team invitations exist (EP-0309), because `client_viewer` is already blocked from settings and overview.
- **Agency-only routes.** `GET /organizations/:orgId/accounts` returns 404 for a direct brand. The brief routes have no HTTP surface yet, so nothing else needs gating.
- **Workspace read.** `GET /organizations/:orgId/workspace` returns `{kind, selfApprovalAllowed}` to members. Non-members get 404.
- **Creation.** `POST /organizations` accepts `workspaceKind` (`agency` or `direct_brand`, default `agency`). Any other value is rejected with 400.

## Consequences

- Migration `0017_direct_brand.sql` adds the two columns, replaces `create_organization` with a 4-argument version (the 3-argument version is dropped), adds `get_workspace`, and replaces `record_asset_review` with the same signature.
- Gaps: there is no organization-creation or sign-up UI in the web app, so `workspaceKind` is reachable only through the API.
- The usability target (time to first approved asset for non-agency users) cannot be measured until real users exist. It is recorded as blocked (EP-0208 style).
- Upgrading an existing agency organization to `direct_brand` is not supported in this slice.
