import { describe, expect, it } from 'vitest';
import { type StaffMember, checkTwoPersonApproval, createRole, createStaffSessions, hasCapability, needsTwoPerson } from '../src/security/staff-access.ts';

// EP-1111: capabilities bundled into roles, two different humans approve sensitive actions, agents never approve,
// and revoking a member ends their sessions at once.

const approver = createRole('approver', ['approve_two_person', 'refund']);
const support = createRole('support', ['support_session']);
const member = (id: string, roles: StaffMember['roles'] = [], kind: StaffMember['kind'] = 'human'): StaffMember => ({ id, kind, roles, revoked: false });

describe('staff capability model and two-person rule (EP-1111)', () => {
  it('grants only the capabilities a role bundles, and rejects an unknown capability', () => {
    const agent = member('support-1', [support]);
    expect(hasCapability(agent, 'support_session')).toBe(true);
    expect(hasCapability(agent, 'refund')).toBe(false);
    expect(() => createRole('bad', ['read_card_numbers' as never])).toThrow(/unknown capability/);
  });

  it('requires two different human approvers, neither of them the requester', () => {
    const requester = member('req-1', [support]);
    const a = member('ap-1', [approver]);
    const b = member('ap-2', [approver]);
    expect(checkTwoPersonApproval({ requester, approvers: [a] })).toEqual({ allowed: false, reason: 'two different human approvers are required' });
    expect(checkTwoPersonApproval({ requester, approvers: [a, a] })).toEqual({ allowed: false, reason: 'two different human approvers are required' });
    expect(checkTwoPersonApproval({ requester, approvers: [a, b] })).toEqual({ allowed: true });
    expect(checkTwoPersonApproval({ requester: a, approvers: [a, b] })).toEqual({ allowed: false, reason: 'the requester cannot approve their own action' });
  });

  it('never accepts an agent as an approver', () => {
    const requester = member('req-1', [support]);
    const agent = member('agent-7', [approver], 'agent');
    const human = member('ap-1', [approver]);
    expect(checkTwoPersonApproval({ requester, approvers: [agent, human] })).toEqual({ allowed: false, reason: 'an agent cannot hold a human approval' });
  });

  it('applies two people to a refund only above the threshold', () => {
    expect(needsTwoPerson('refund', 5000, 10_000)).toBe(false);
    expect(needsTwoPerson('refund', 15_000, 10_000)).toBe(true);
    expect(needsTwoPerson('role_change', null, 10_000)).toBe(true);
  });

  it('ends every session of a revoked member at once', () => {
    const sessions = createStaffSessions();
    const alice = member('alice', [approver]);
    const members = new Map([['alice', alice]]);
    sessions.open('alice', 'tok-1');
    sessions.open('alice', 'tok-2');
    expect(sessions.isValid('tok-1', members)).toBe(true);
    sessions.revokeMember('alice');
    expect(sessions.isValid('tok-1', members)).toBe(false);
    expect(sessions.isValid('tok-2', members)).toBe(false);
  });
});
