// Time-bound support access (EP-1103, blueprint Part 26.7). A staff member may read a tenant only under a grant that states its
// purpose, lasts a limited time and can be revoked. Access expires by time check, so nothing needs cleaning up. Break-glass
// access needs a reason and an elevated approver, and it expires the same way. Every privileged read is written to an
// append-only audit log, whether it is allowed or refused.

export interface SupportGrant {
  id: string;
  tenantId: string;
  staffId: string;
  purpose: string;
  expiresAt: Date;
  customerApproved: boolean;
  breakGlass: { reason: string; elevatedApproverId: string } | null;
  revokedAt: Date | null;
}

export interface AuditEntry {
  at: Date;
  staffId: string;
  tenantId: string;
  action: string;
  allowed: boolean;
  grantId: string | null;
  detail: string;
}

export const MAX_GRANT_HOURS = 72; // matches support_access_grants in database/migrations/0004_platform_admin.sql

export interface SupportAccess {
  grant(input: Omit<SupportGrant, 'id' | 'revokedAt'>, now: Date): SupportGrant;
  revoke(grantId: string, now: Date): void;
  readTenantData(input: { staffId: string; tenantId: string; action: string; now: Date }): { allowed: true; grantId: string } | { allowed: false; reason: string };
  auditLog(): readonly AuditEntry[];
}

export function createSupportAccess(): SupportAccess {
  const grants = new Map<string, SupportGrant>();
  const audit: AuditEntry[] = [];
  let sequence = 0;

  const activeGrantFor = (staffId: string, tenantId: string, now: Date): SupportGrant | undefined =>
    [...grants.values()].find((g) => g.staffId === staffId && g.tenantId === tenantId && g.revokedAt === null && now < g.expiresAt);

  return {
    grant(input, now) {
      if (input.purpose.trim() === '') throw new Error('a support grant needs a purpose');
      const hours = (input.expiresAt.getTime() - now.getTime()) / 3_600_000;
      if (hours <= 0) throw new Error('a support grant must expire in the future');
      if (hours > MAX_GRANT_HOURS) throw new Error(`a support grant may last at most ${MAX_GRANT_HOURS} hours`);
      if (input.breakGlass && input.breakGlass.reason.trim() === '') throw new Error('break-glass access needs a reason');
      if (input.breakGlass && input.breakGlass.elevatedApproverId === input.staffId) {
        throw new Error('the staff member cannot approve their own break-glass access');
      }
      if (!input.breakGlass && !input.customerApproved) throw new Error('access without break-glass needs the customer approval');
      sequence += 1;
      const grant: SupportGrant = { ...input, id: `grant-${sequence}`, revokedAt: null };
      grants.set(grant.id, grant);
      return grant;
    },

    revoke(grantId, now) {
      const grant = grants.get(grantId);
      if (!grant) throw new Error(`unknown grant ${grantId}`);
      grant.revokedAt = grant.revokedAt ?? now;
    },

    readTenantData({ staffId, tenantId, action, now }) {
      const grant = activeGrantFor(staffId, tenantId, now);
      if (!grant) {
        audit.push({ at: now, staffId, tenantId, action, allowed: false, grantId: null, detail: 'no active grant' });
        return { allowed: false, reason: 'no active support grant for this tenant' };
      }
      audit.push({ at: now, staffId, tenantId, action, allowed: true, grantId: grant.id, detail: grant.purpose });
      return { allowed: true, grantId: grant.id };
    },

    auditLog() {
      return [...audit];
    },
  };
}
