// Collaboration notifications (EP-0708, guide section 9). A collaborator or team member is told when something needs them: an
// approval request, a comment, a change. Duplicate notices for the same event are sent once, and a notice is sent only to a
// person who can act on it under their current permissions. Quiet hours hold non-urgent notices until the recipient's morning.

export type NoticeKind = 'approval_requested' | 'comment_added' | 'change_requested' | 'deadline_near';

export interface Notice {
  eventId: string;
  kind: NoticeKind;
  recipient: string;
  assetId: string;
  urgent: boolean;
}

export interface NotificationPlan {
  send: Notice[];
  held: Notice[];
  suppressed: Array<{ notice: Notice; reason: 'duplicate' | 'no_permission' }>;
}

export function planNotifications(input: {
  notices: readonly Notice[];
  canAct: (recipient: string, assetId: string, kind: NoticeKind) => boolean;
  quietHours: boolean;
}): NotificationPlan {
  const seen = new Set<string>();
  const plan: NotificationPlan = { send: [], held: [], suppressed: [] };
  for (const notice of input.notices) {
    const key = `${notice.eventId}|${notice.recipient}`;
    if (seen.has(key)) {
      plan.suppressed.push({ notice, reason: 'duplicate' });
      continue;
    }
    seen.add(key);
    if (!input.canAct(notice.recipient, notice.assetId, notice.kind)) {
      plan.suppressed.push({ notice, reason: 'no_permission' });
      continue;
    }
    if (input.quietHours && !notice.urgent) plan.held.push(notice);
    else plan.send.push(notice);
  }
  return plan;
}
