# ADR 0003 — Tenancy strategy

Status: **Accepted** (owner approval given in session). Owner: bburish. Approver: bburish. Review date: _TBD_.

## Context

The product has Platform Admin, Agency, Client, and Direct Brand workspaces. Platform Admin is never reachable by customer identities. Data isolation between tenants is mandatory.

## Options

1. Row-level tenancy with `tenant_id` on every row and enforced in the data layer.
2. Schema-per-tenant in PostgreSQL.
3. Database-per-tenant.

## Proposed decision

Option 1 (row-level tenancy) with PostgreSQL row-level security as a second guard. Revisit if the owner needs stronger isolation for enterprise tiers.

## Consequences

- Every table carries a tenant key and an index on it.
- Isolation tests are required in Phase 1 (cross-tenant access must fail).
