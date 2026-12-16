// Role names follow blueprint section 3.2. The permission matrix below is a
// PROPOSED default (see docs/adr/0005-permission-matrix.md); it is data, not
// logic, so the owner can change it without touching the enforcement code.

export const ORG_ROLES = [
  'organization_owner',
  'organization_admin',
  'creative_manager',
  'marketing_manager',
  'team_leader',
  'team_member',
  'finance_manager',
  'client_viewer',
] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const PERMISSIONS = [
  'organization.read',
  'organization.manage',
  'members.read',
  'members.manage',
  'content.read',
  'content.write',
  'content.approve',
  'finance.read',
  'finance.write',
  'audit.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Readonly<Record<OrgRole, readonly Permission[]>> = {
  organization_owner: PERMISSIONS,
  organization_admin: PERMISSIONS.filter((p) => p !== 'finance.write'),
  creative_manager: ['organization.read', 'members.read', 'content.read', 'content.write', 'content.approve'],
  marketing_manager: ['organization.read', 'members.read', 'content.read', 'content.write', 'content.approve'],
  team_leader: ['organization.read', 'members.read', 'content.read', 'content.write'],
  team_member: ['organization.read', 'content.read', 'content.write'],
  finance_manager: ['organization.read', 'content.read', 'finance.read', 'finance.write'],
  client_viewer: ['organization.read', 'content.read'],
};

export interface Membership {
  organizationId: string;
  role: OrgRole;
}

export function isOrgRole(value: unknown): value is OrgRole {
  return typeof value === 'string' && (ORG_ROLES as readonly string[]).includes(value);
}

export function can(membership: Membership | null | undefined, permission: Permission): boolean {
  if (!membership || !isOrgRole(membership.role)) {
    return false;
  }
  return ROLE_PERMISSIONS[membership.role].includes(permission);
}

// Fails closed: a missing membership, a mismatched organization, or a missing
// permission all return false. The caller decides how to respond.
export function canAccessOrganization(
  membership: Membership | null | undefined,
  requestedOrganizationId: string,
  permission: Permission,
): boolean {
  if (!membership || membership.organizationId !== requestedOrganizationId) {
    return false;
  }
  return can(membership, permission);
}
