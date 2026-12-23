# EP-0005 — Architecture and security boundary review

Status: draft for owner review. Nothing here is accepted. Authorization claims come from the code and migrations on the current branch. Required-state items come from the build guide and are marked as such.

## 1. Scope and evidence

| Area | Evidence |
|---|---|
| DB tenancy and RLS | `database/migrations/0001_identity_and_tenancy.sql` through `0023_scene_references.sql` |
| Client grants | `database/migrations/0002_client_grants.sql` |
| Platform admin and support access | `database/migrations/0004_platform_admin.sql`, `0005_platform_hardening.sql` |
| Tenant context | `packages/db/src/index.ts` (`withTenantContext`, about line 44) |
| Per-request session check | `apps/api/src/session-guard.ts` |
| Route registration | `apps/api/src/server.ts` |
| Provider job webhooks | `apps/api/src/providers/webhooks.ts` |

## 2. Trust boundaries

Current state is the code on this branch. Required state is the guide's list (EP-0005), refined where the code shows a different boundary.

| ID | Boundary | Trusted side | Untrusted side | Current enforcement |
|---|---|---|---|---|
| B1 | Browser or client to API | Server | Client (customer, agency, platform user) | Session token checked against the DB on each request (`session-guard.ts`). |
| B2 | API to Postgres | DB functions | API process | API runs as `episode_app`. Tables with `FORCE ROW LEVEL SECURITY` are reached only through `SECURITY DEFINER` functions. The tenant id is set by `set_config('app.org_id', …, true)` in `withTenantContext`. |
| B3 | Customer tenant to customer tenant | Own org (`org_id`) | Other orgs | RLS policies `*_tenant` on tenant tables. Every table in 0001–0023 that holds tenant data has one. |
| B4 | Agency to client account | Agency org | Client account (a tenant's client data) | Client grants (`grant_client_access`, `accept_client_grant`, `revoke_client_access`, `client_access_allowed`) in `0002_client_grants.sql`. Access is an explicit grant row. |
| B5 | Platform domain to customer tenant | Platform admin | Customer org | `platform_*` functions in `0004` and `0005`. Support access is granted by the customer (`customer_grant_support_access`, `customer_revoke_support_access`). Break-glass is `platform_request_break_glass`. |
| B6 | Auth domain to app domain | `episode_auth` role | `episode_app` role | Separate DB roles. Auth functions (lookup, register, create session, login reserve) are granted only to `episode_auth`. |
| B7 | Agent runtime / workers to DB | Email and worker functions | Worker process | Worker functions are `SECURITY DEFINER` and bypass RLS for the owner role. `0014_worker_org_guard.sql` adds a guard. Workers claim deliveries by id (`claim_email_deliveries`). |
| B8 | Provider (AI and media vendors) to Episode | Verified webhook | Provider network | HMAC-SHA256 over `timestamp.body`, with a 5-minute tolerance and a timing-safe compare (`verifyWebhookSignature`). Event ids are deduped in memory only. |
| B9 | Episode to providers (outbound) | Episode routing and policy | Provider | Routing hard filters (region, capability, verified provenance, budget, latency, availability) in `apps/api/src/providers/routing.ts`. Only fallback on `unavailable` and `rate_limited` (EP-0414). |
| B10 | Asset upload and download | Scanner and moderator | Uploaded content | `server.ts` requires an asset scanner and moderator outside dev and test. Downloads go through `get_asset_version_for_download` with an org check. |

## 3. Boundary crossings and how each is authorized

Each row is one place where data or control crosses a boundary. "Check" names the mechanism that runs.

| # | Crossing | Operation (function or route) | Check |
|---|---|---|---|
| C1 | Client → API, any authenticated call | Every route | `createSessionGuard` resolves the session against the DB (`auth_resolve_session` or `platform_resolve_session`). |
| C2 | API → DB, tenant data | `withTenantContext` plus any `*_tenant` table | `app.org_id` is set for the transaction. RLS filters rows. |
| C3 | API → DB, membership change | `set_membership_role`, `invite_member`, `accept_invitation` | Role checks in the `SECURITY DEFINER` body (`0001`). |
| C4 | API → DB, session revocation | `auth_revoke_session`, `revoke_member_sessions` | Caller's role and org (`0001`, `0016`). |
| C5 | API → DB, agency reads client data | `auth_list_client_grants`, `client_access_allowed` | Active grant row for the client account (`0002`). |
| C6 | Agency → client account, grant creation | `grant_client_access` | Caller must be an agency member with rights. Grant must be accepted by the client (`accept_client_grant`). |
| C7 | Agency → client account, revocation | `revoke_client_access` | Caller must be a manager of the agency org (`client_grant_manager`). Only the agency side can revoke (`0002`, line 118 onward). |
| C8 | API → DB, brief and campaign writes | `submit_client_brief`, `submit_agency_brief`, `create_campaign`, `transition_campaign` | Org check and, for campaigns, expected-version check (`0008`, `0009`). |
| C9 | API → DB, asset writes | `create_asset`, `add_asset_version`, `archive_asset` | `asset_write_allowed(text, uuid)` (`0010`, `0021`). |
| C10 | API → DB, asset reads and downloads | `list_assets`, `get_asset_version_for_download` | Each raises 42501 when the caller lacks access (`0010`, lines 154 and 181). The client-account grant path is not traced line by line here (see G8). |
| C11 | Platform admin → customer org, read | `platform_view_organization`, `platform_list_granted_organizations` | Active customer support grant (`0004`, `0005`). |
| C12 | Platform admin → customer org, break-glass | `platform_request_break_glass` | Role must be `platform_owner` or `platform_administrator`. Re-authentication within 5 minutes. Reason of at least 10 characters (`0005`, line 56 onward). No second approver or review in the DB (see gap G3). |
| C13 | Customer → platform, support grant | `customer_grant_support_access`, `customer_revoke_support_access` | Grant and revoke functions in `0004` (lines 293–294). The exact caller check is not traced line by line here (see G8). Expiry is `timestamptz`. |
| C14 | Auth service → session store | `auth_create_session`, `platform_create_session` (role `episode_auth`) | Only the auth role has execute. The app role does not (`0001`, `0004`). |
| C15 | Auth service → login | `auth_login_reserve`, `auth_login_clear_failures` (role `episode_auth`) | Lockout counter in the DB (`0006`). |
| C16 | Worker → email deliveries | `claim_email_deliveries`, `record_delivery_result` | Owner-role functions. Worker-only grant to `episode_app` (`0013`, `0014`). |
| C17 | Provider → Episode, job status webhook | `POST` webhook handler | HMAC signature, timestamp tolerance, and state-machine transition check (`webhooks.ts`). |
| C18 | Episode → provider, job submit | Adapter `submit` | Idempotency key per job. Fallback reconciles before resubmitting (`fallback-chain.ts`). |
| C19 | Episode → provider, data sent | Prompt and asset payloads to a model | Routing rejects a model whose region is not allowed (`routing.ts`). Provider data-use terms are unverified (see gap G5). |

## 4. Data ownership

| Data | Owner (tenant or platform) | Written by | Read by |
|---|---|---|---|
| Organization, memberships, invitations | Customer org | `0001` functions | Own org members; platform via support grant |
| Session and login state | Platform | `episode_auth` role only | Auth functions |
| Briefs, campaigns, scenes, character profiles, brand profiles | Customer org (or the client account the agency manages) | Org members with the right role | Org members; agency via client grant (C5) |
| Assets and versions | Owning org or client account | `asset_write_allowed` | Per C10 |
| Audit log | Platform (append-only) | `audit_append` (`0001`, `0003`) | Org admins; platform |
| Provider job state and events | Episode (per org) | Job lifecycle and webhook receiver | Org members |
| Routing and fallback decisions | Episode | Routing engine (not yet persisted, see G6) | Platform |
| Model registry and capability records | Platform | Platform admin (manual) | All orgs via routing |

## 5. Gaps and owner decisions

Each item has impact, options, and a recommendation. Items touching security, data, money, or scope need an owner decision.

| ID | Gap | Impact | Options | Recommendation | Owner decision needed |
|---|---|---|---|---|---|
| G1 | Webhook dedupe was in memory (`webhooks.ts`). A restart or second instance let a replayed event apply twice. **Implemented:** migration 0024 (`claim_webhook_event`, `release_webhook_event`) with `createPostgresEventClaims`; the receiver claims before applying and releases the claim on rejection. Accepted by the owner on 2026-12-23 ("approve"). | Security and data integrity | (a) Unique constraint on event id in DB. (b) Keep in memory (single instance only). | (a) before multi-instance deployment. | Yes |
| G2 | Routing and fallback decisions were not persisted (EP-0413, EP-0414). **Implemented:** migration 0025 (`provider_routing_decisions`, tenant RLS, `record_routing_decision` checks the writer's role) with `recordRoutingDecision` and `toRoutingRecord`. Every record carries the policy version, candidates, fallback count and stop reason. Accepted by the owner on 2026-12-23 ("approve"). | Auditability of provider data flow | (a) Migration 0025 with a decision table. (b) Log only. | (a), so each provider call can be traced to a policy version. | Yes (schema) |
| G3 | Break-glass (`platform_request_break_glass`) had no tenant alert and no second approver. It was gated by role, re-auth and reason, and each grant already expired after one hour. **Implemented:** migration 0026 writes a `tenant_security_alerts` row for every organization owner in the same transaction as the grant; owners read them with `list_security_alerts`. **Not done:** two-person approval (option (a)). Accepted at the recommended scope (b) on 2026-12-23 ("approve"). Two-person approval (a) not approved. | Platform access to customer data | (a) Two-person approval. (b) Time-bound grant with audit alert. | (b) at minimum. | Yes |
| G4 | Client grants can be revoked only by the agency side. The client account has no revoke path in the DB. | Client control over agency access | (a) Keep agency-only revoke. (b) Let the client revoke too. | Owner to decide. The current code is agency-only. | Yes |
| G5 | Provider data-use and retention terms are unverified (EP-0412). **Implemented:** routing and fallback block any provider without `dataTermsVerified: true` for customer data. Customer data is the default; a task must declare `customerData: false` to use an unverified provider. Every current provider is unverified, so no provider can serve customer data until EP-0412 verifies one. Accepted by the owner on 2026-12-23 ("approve"). Provider verification (EP-0412) still pending. | Customer data sent to providers | Verify each provider's terms; mark unconfirmed until then. | Block production use of unverified providers with customer data. | Yes (money and data) |
| G6 | Role names differ between the HTML spec and blueprint (EP-0004 scope). | Authorization model | Align to Part 26.3. | Resolve in EP-0004 first. | Yes |
| G7 | README and IMPLEMENTATION_PLAN are stale and describe Phase 0 with no app code. | Onboarding and review accuracy | Update or archive. | Update with the next meaningful change. | No |
| G8 | Rows C10 and C13 cite function names but not their full authorization logic. | Review completeness | Trace the bodies of the asset download and support-grant functions, then confirm each check. | Do this before the document is accepted. | No |

## 6. Diagram

```mermaid
flowchart LR
  subgraph Clients
    CU[Customer user]
    AG[Agency user]
    PA[Platform admin]
  end
  subgraph Episode
    API[API server]
    AUTH[(episode_auth role)]
    APP[(episode_app role)]
    DB[(Postgres with RLS and SECURITY DEFINER functions)]
    WK[Workers: email and jobs]
    WH[Webhook receiver]
  end
  subgraph External
    PR[AI and media providers]
  end

  CU -- B1 session --> API
  AG -- B1 session --> API
  PA -- B1 session --> API
  API -- B2 tenant context --> APP --> DB
  API -- B6 --> AUTH --> DB
  DB -. B3 RLS per org .- DB
  DB -. B4 client grant .- DB
  PA -- B5 support grant --> DB
  WK -- B7 owner-role functions --> DB
  API -- B9 routed submit --> PR
  PR -- B8 signed webhook --> WH --> DB
```

## 7. Review

- Status: draft. Owner approval required before any gap is closed.
- Next: resolve G1 and G2 before EP-0413 is merged (the customer override needs them).
