// External collaborators (EP-0707, guide section 9). An outside collaborator is invited to specific assets with specific actions
// (comment or approve), for a limited time, and can be revoked. An invitation cannot exceed 30 days. A collaborator sees and
// acts only on what the invitation names.

export const COLLABORATOR_ACTIONS = ['comment', 'approve'] as const;
export type CollaboratorAction = (typeof COLLABORATOR_ACTIONS)[number];

export const MAX_INVITATION_DAYS = 30;

export interface Invitation {
  id: string;
  email: string;
  assetIds: readonly string[];
  actions: readonly CollaboratorAction[];
  expiresAt: Date;
  revokedAt: Date | null;
}

export function createInvitation(input: { id: string; email: string; assetIds: readonly string[]; actions: readonly CollaboratorAction[]; expiresAt: Date }, now: Date): Invitation {
  if (input.assetIds.length === 0) throw new Error('an invitation must name at least one asset');
  if (input.actions.length === 0) throw new Error('an invitation must grant at least one action');
  const days = (input.expiresAt.getTime() - now.getTime()) / 86_400_000;
  if (days <= 0) throw new Error('an invitation must expire in the future');
  if (days > MAX_INVITATION_DAYS) throw new Error(`an invitation may last at most ${MAX_INVITATION_DAYS} days`);
  return { ...input, revokedAt: null };
}

export function collaboratorMayAct(invitation: Invitation, assetId: string, action: CollaboratorAction, now: Date): boolean {
  return (
    invitation.revokedAt === null &&
    now < invitation.expiresAt &&
    invitation.assetIds.includes(assetId) &&
    invitation.actions.includes(action)
  );
}
