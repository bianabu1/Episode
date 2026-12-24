import { describe, expect, it } from 'vitest';
import { collaboratorMayAct, createInvitation } from '../src/collaboration/collaborators.ts';
import { type ApprovedScope, applyChangeRequest, billableCents, canStartWork, scopeTotalCents } from '../src/agency/scope.ts';

// EP-0707: a collaborator sees and acts only on what the invitation names, for a limited time, until revoked.
// EP-0706: work outside the approved scope cannot start; an unapproved change is not applied and not billed.

const now = new Date('2026-06-01T10:00:00Z');
const day = (n: number) => new Date(now.getTime() + n * 86_400_000);

describe('external collaborators (EP-0707)', () => {
  const invitation = createInvitation({ id: 'inv-1', email: 'client@example.com', assetIds: ['asset-1'], actions: ['approve'], expiresAt: day(14) }, now);

  it('lets a collaborator act only on the named asset and the named actions', () => {
    expect(collaboratorMayAct(invitation, 'asset-1', 'approve', now)).toBe(true);
    expect(collaboratorMayAct(invitation, 'asset-1', 'comment', now)).toBe(false);
    expect(collaboratorMayAct(invitation, 'asset-2', 'approve', now)).toBe(false);
  });

  it('ends access at expiry, and when revoked', () => {
    expect(collaboratorMayAct(invitation, 'asset-1', 'approve', day(15))).toBe(false);
    expect(collaboratorMayAct({ ...invitation, revokedAt: now }, 'asset-1', 'approve', now)).toBe(false);
  });

  it('refuses an invitation lasting more than 30 days, or naming nothing', () => {
    expect(() => createInvitation({ id: 'x', email: 'a@b.c', assetIds: ['a'], actions: ['comment'], expiresAt: day(31) }, now)).toThrow(/at most 30 days/);
    expect(() => createInvitation({ id: 'x', email: 'a@b.c', assetIds: [], actions: ['comment'], expiresAt: day(2) }, now)).toThrow(/at least one asset/);
  });
});

describe('service scope and change requests (EP-0706)', () => {
  const scope: ApprovedScope = {
    items: [
      { id: 'brief', description: 'Creative brief', priceCents: 50_000 },
      { id: 'videos-4', description: 'Four short videos', priceCents: 200_000 },
    ],
    approvedVersion: 1,
  };

  it('blocks work outside the approved scope', () => {
    expect(canStartWork(scope, 'brief')).toBe(true);
    expect(canStartWork(scope, 'extra-animation')).toBe(false);
  });

  it('applies a change request only once the client approves it', () => {
    const extra: ApprovedScope = scope;
    const request = { id: 'cr-1', add: [{ id: 'extra-animation', description: 'Logo sting', priceCents: 30_000 }], remove: [], clientApproved: false };
    const unapproved = applyChangeRequest(extra, request);
    expect(unapproved).toEqual({ scope, applied: false });
    expect(canStartWork(unapproved.scope, 'extra-animation')).toBe(false);
    expect(billableCents(unapproved.scope, ['extra-animation'])).toBe(0);

    const approved = applyChangeRequest(scope, { ...request, clientApproved: true });
    expect(approved.applied).toBe(true);
    expect(approved.scope.approvedVersion).toBe(2);
    expect(scopeTotalCents(approved.scope)).toBe(280_000);
  });

  it('removes items on an approved change and refuses to add an item twice', () => {
    const removed = applyChangeRequest(scope, { id: 'cr-2', add: [], remove: ['videos-4'], clientApproved: true });
    expect(removed.scope.items.map((i) => i.id)).toEqual(['brief']);
    expect(() => applyChangeRequest(scope, { id: 'cr-3', add: [{ id: 'brief', description: 'dup', priceCents: 1 }], remove: [], clientApproved: true })).toThrow(/already exists/);
  });
});
