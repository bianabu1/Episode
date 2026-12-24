import { describe, expect, it } from 'vitest';
import { createSupportAccess } from '../src/security/support-access.ts';

// EP-1103: privileged reads are audited, access expires without cleanup, and break-glass needs a reason and another approver.

const now = new Date('2026-06-01T10:00:00Z');
const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3_600_000);
const base = { tenantId: 'org-1', staffId: 'support-1', purpose: 'investigate failed export', expiresAt: hoursFromNow(4), customerApproved: true, breakGlass: null };

describe('time-bound support access (EP-1103)', () => {
  it('allows a read under an active grant and records it in the audit log', () => {
    const access = createSupportAccess();
    access.grant(base, now);
    expect(access.readTenantData({ staffId: 'support-1', tenantId: 'org-1', action: 'read_exports', now })).toMatchObject({ allowed: true });
    expect(access.auditLog()).toEqual([
      expect.objectContaining({ allowed: true, action: 'read_exports', detail: 'investigate failed export', staffId: 'support-1' }),
    ]);
  });

  it('expires by time without any cleanup, and refuses and audits the read afterwards', () => {
    const access = createSupportAccess();
    access.grant(base, now);
    const later = hoursFromNow(5);
    expect(access.readTenantData({ staffId: 'support-1', tenantId: 'org-1', action: 'read_exports', now: later })).toEqual({
      allowed: false,
      reason: 'no active support grant for this tenant',
    });
    expect(access.auditLog().at(-1)).toMatchObject({ allowed: false, detail: 'no active grant' });
  });

  it('ends access at once when the grant is revoked', () => {
    const access = createSupportAccess();
    const grant = access.grant(base, now);
    access.revoke(grant.id, now);
    expect(access.readTenantData({ staffId: 'support-1', tenantId: 'org-1', action: 'read_exports', now }).allowed).toBe(false);
  });

  it('refuses a grant with no purpose, a lifetime over the maximum, or access the customer has not approved', () => {
    const access = createSupportAccess();
    expect(() => access.grant({ ...base, purpose: ' ' }, now)).toThrow(/needs a purpose/);
    expect(() => access.grant({ ...base, expiresAt: hoursFromNow(48) }, now)).toThrow(/at most 24 hours/);
    expect(() => access.grant({ ...base, customerApproved: false }, now)).toThrow(/customer approval/);
  });

  it('requires a reason and a different elevated approver for break-glass access', () => {
    const access = createSupportAccess();
    expect(() =>
      access.grant({ ...base, customerApproved: false, breakGlass: { reason: '', elevatedApproverId: 'lead-1' } }, now),
    ).toThrow(/needs a reason/);
    expect(() =>
      access.grant({ ...base, customerApproved: false, breakGlass: { reason: 'outage', elevatedApproverId: 'support-1' } }, now),
    ).toThrow(/own break-glass/);
    expect(
      access.grant({ ...base, customerApproved: false, breakGlass: { reason: 'outage', elevatedApproverId: 'lead-1' } }, now).breakGlass,
    ).toEqual({ reason: 'outage', elevatedApproverId: 'lead-1' });
  });
});
