# ADR 0059 — Identity lifecycle decisions for EP-0209 and EP-0210

Status: **Accepted under the owner's standing approval ("approve everything", "do the recommendation"), recommended defaults.** Owner: bburish. Review trigger: before the first customer organization is created, or before Phase 2 exit.

## Context

EP-0209 (invitations and organization lifecycle) and EP-0210 (verification and acceptance records) list decisions the guide does not make: role templates for invitations, merge and split rules, the agency-to-client ownership transfer, email and organization verification, and owner emergency recovery. Some depend on the mail provider (EP-0111) or an MFA provider that does not exist yet.

Already built: invitations with expiry and single acceptance (0001, ADR 0017), audited ownership transfer (0028), explicit active organization per session (0030), versioned terms acceptance (0029).

## Decisions (recommended defaults)

1. **Invitation role templates.** An invitation carries a role from the existing role list (`memberships.role`). No separate template table is added in release 1. Template names, if the product needs them, are a UI concern that maps to these roles. A template is not a permission set of its own. Reason: a second permission source would need its own matrix (ADR 0005).
2. **Merge and split of organizations.** Not supported in release 1. Organizations stay separate. Reason: merging moves tenant data across row-level security boundaries, which needs a design and a security review of its own.
3. **Agency-to-client ownership transfer.** Deferred. The client account model (ADR 0031) lets an agency manage a client account, but it does not define an owner that a client can hold. Transfer needs that model first, plus a client-side consent record (EP-0210). Owner to confirm the model.
4. **Email and organization verification.** Deferred until the mail provider exists (EP-0111). Until then, invitations are accepted from a signed-in session only, which is the current behaviour (ADR 0017).
5. **Owner emergency recovery and MFA.** Deferred. The database stores no credentials and no MFA factors (ADR 0021 leaves this to the auth service). Recovery that bypasses MFA is not allowed without a documented human process. That process is an owner decision.

## Consequences

- EP-0209 acceptance items for role templates, merge and split, and the agency-to-client transfer are recorded as deferred with this ADR. They are not implemented.
- EP-0210 email verification, recovery and MFA stay blocked on EP-0111 and an owner decision.
- No schema change in this ADR.

## Options considered

- Implement role templates as a separate table now. Rejected: a second permission source with no matrix.
- Implement merge now. Rejected: crosses tenant boundaries without a design.
- Build an agency-to-client transfer on the current client grant model. Rejected: the grant model (ADR 0019) has no owner concept to transfer.
