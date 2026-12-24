// Staff capability model and two-person rule (EP-1111, blueprint Part 26.7). Permissions are capabilities bundled into roles
// that can be edited. Certain actions need two different human approvers, neither of them the requester. Agents never
// hold a human approval. Revoking a staff member ends every one of their sessions at once. Payment instrument data is
// never part of any capability, so no role can reach it.

export const CAPABILITIES = [
  'refund',
  'price_book_change',
  'credit_adjustment',
  'role_change',
  'agent_autonomy_change',
  'data_deletion',
  'bulk_export',
  'support_session',
  'approve_two_person',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

export const TWO_PERSON_ACTIONS = ['refund', 'price_book_change', 'credit_adjustment', 'role_change', 'agent_autonomy_change', 'data_deletion'] as const;
export type TwoPersonAction = (typeof TWO_PERSON_ACTIONS)[number];

export interface Role {
  name: string;
  capabilities: ReadonlySet<Capability>;
}

export interface StaffMember {
  id: string;
  kind: 'human' | 'agent';
  roles: readonly Role[];
  revoked: boolean;
}

export function createRole(name: string, capabilities: readonly Capability[]): Role {
  const unknown = capabilities.filter((c) => !(CAPABILITIES as readonly string[]).includes(c));
  if (unknown.length > 0) throw new Error(`unknown capability: ${unknown.join(', ')}`);
  return { name, capabilities: new Set(capabilities) };
}

export function hasCapability(member: StaffMember, capability: Capability): boolean {
  if (member.revoked) return false;
  return member.roles.some((role) => role.capabilities.has(capability));
}

// A two-person action needs two distinct human approvers, each holding the approval capability, and neither is the requester.
// Agents can request but never approve. A refund at or below the threshold does not need two people.
export function needsTwoPerson(action: TwoPersonAction, amountCents: number | null, refundThresholdCents: number): boolean {
  if (action === 'refund') return (amountCents ?? Number.POSITIVE_INFINITY) > refundThresholdCents;
  return true;
}

export type TwoPersonDecision = { allowed: true } | { allowed: false; reason: string };

export function checkTwoPersonApproval(input: {
  requester: StaffMember;
  approvers: readonly StaffMember[];
}): TwoPersonDecision {
  const humanApprovers = new Map<string, StaffMember>();
  for (const approver of input.approvers) {
    if (approver.kind !== 'human') return { allowed: false, reason: 'an agent cannot hold a human approval' };
    if (approver.id === input.requester.id) return { allowed: false, reason: 'the requester cannot approve their own action' };
    if (!hasCapability(approver, 'approve_two_person')) return { allowed: false, reason: `${approver.id} lacks the approval capability` };
    humanApprovers.set(approver.id, approver);
  }
  if (humanApprovers.size < 2) return { allowed: false, reason: 'two different human approvers are required' };
  return { allowed: true };
}

// Sessions. Revoking a member ends all of their sessions at once; no session survives the revocation.
export interface StaffSessions {
  open(memberId: string, token: string): void;
  isValid(token: string, members: ReadonlyMap<string, StaffMember>): boolean;
  revokeMember(memberId: string): void;
}

export function createStaffSessions(): StaffSessions {
  const sessions = new Map<string, string>(); // token -> member id
  const revokedMembers = new Set<string>();
  return {
    open(memberId, token) {
      sessions.set(token, memberId);
    },
    isValid(token, members) {
      const memberId = sessions.get(token);
      if (!memberId || revokedMembers.has(memberId)) return false;
      const member = members.get(memberId);
      return member !== undefined && !member.revoked;
    },
    revokeMember(memberId) {
      revokedMembers.add(memberId);
      for (const [token, owner] of [...sessions]) if (owner === memberId) sessions.delete(token);
    },
  };
}
