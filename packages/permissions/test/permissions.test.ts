import { describe, expect, it } from 'vitest';
import { can, canAccessOrganization, isOrgRole, ROLE_PERMISSIONS } from '../src/index.ts';

const ORG_A = 'org-a';
const ORG_B = 'org-b';

describe('can', () => {
  it('grants a permission that the role holds', () => {
    expect(can({ organizationId: ORG_A, role: 'creative_manager' }, 'content.approve')).toBe(true);
  });

  it('denies a permission the role does not hold', () => {
    expect(can({ organizationId: ORG_A, role: 'team_member' }, 'content.approve')).toBe(false);
  });

  it('denies client_viewer any write access', () => {
    expect(can({ organizationId: ORG_A, role: 'client_viewer' }, 'content.write')).toBe(false);
  });

  it('gives finance.write only to the owner, not to the admin', () => {
    expect(can({ organizationId: ORG_A, role: 'organization_admin' }, 'finance.write')).toBe(false);
    expect(can({ organizationId: ORG_A, role: 'organization_owner' }, 'finance.write')).toBe(true);
  });

  it('fails closed without a membership', () => {
    expect(can(null, 'content.read')).toBe(false);
    expect(can(undefined, 'content.read')).toBe(false);
  });

  it('fails closed for a role value that is not in the matrix', () => {
    expect(can({ organizationId: ORG_A, role: 'platform_root' as never }, 'content.read')).toBe(false);
  });
});

describe('canAccessOrganization', () => {
  it('denies another tenant even when the role would allow the action at home', () => {
    const membership = { organizationId: ORG_A, role: 'organization_owner' as const };
    expect(canAccessOrganization(membership, ORG_B, 'content.read')).toBe(false);
  });

  it('allows the member organization when the permission is held', () => {
    const membership = { organizationId: ORG_A, role: 'team_member' as const };
    expect(canAccessOrganization(membership, ORG_A, 'content.read')).toBe(true);
  });
});

describe('role matrix', () => {
  it('defines every organization role from blueprint section 3.2', () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual(
      [
        'client_viewer',
        'creative_manager',
        'finance_manager',
        'marketing_manager',
        'organization_admin',
        'organization_owner',
        'team_leader',
        'team_member',
      ].sort(),
    );
  });

  it('recognises only known roles', () => {
    expect(isOrgRole('team_leader')).toBe(true);
    expect(isOrgRole('Team Leader')).toBe(false);
  });
});
