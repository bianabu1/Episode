export const BADGE_TONES = ['neutral', 'success', 'warning', 'danger', 'info'] as const;
export type BadgeTone = (typeof BADGE_TONES)[number];

export interface StatusEntry {
  label: string;
  tone: BadgeTone;
}

// Each status value is defined once here. Labels are the glossary terms shown in the UI.
export const STATUS_REGISTRY = {
  'campaign.draft': { label: 'Draft', tone: 'neutral' },
  'campaign.active': { label: 'Active', tone: 'info' },
  'campaign.paused': { label: 'Paused', tone: 'warning' },
  'campaign.completed': { label: 'Completed', tone: 'success' },
  'campaign.archived': { label: 'Archived', tone: 'neutral' },
  'job.queued': { label: 'Queued', tone: 'neutral' },
  'job.running': { label: 'Running', tone: 'info' },
  'job.succeeded': { label: 'Succeeded', tone: 'success' },
  'job.failed': { label: 'Failed', tone: 'danger' },
  'job.cancelled': { label: 'Cancelled', tone: 'neutral' },
  'approval.pending': { label: 'Awaiting approval', tone: 'warning' },
  'approval.approved': { label: 'Approved', tone: 'success' },
  'approval.changes_requested': { label: 'Changes requested', tone: 'warning' },
  'approval.rejected': { label: 'Rejected', tone: 'danger' },
  'agent.available': { label: 'Available', tone: 'success' },
  'agent.working': { label: 'Working', tone: 'info' },
  'agent.paused': { label: 'Paused', tone: 'warning' },
  'agent.offline': { label: 'Offline', tone: 'neutral' },
} as const satisfies Record<string, StatusEntry>;

export type StatusKey = keyof typeof STATUS_REGISTRY;

export function statusEntry(key: StatusKey): StatusEntry {
  return STATUS_REGISTRY[key];
}
