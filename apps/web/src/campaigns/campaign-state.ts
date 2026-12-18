import { ApiError } from '../lib/api-client';
import type { Campaign, CampaignInput, CampaignStatus } from './campaign-types';

// Mirrors the moves allowed by transition_campaign (database/migrations/0009_campaigns.sql, ADR 0032).
// The server stays the authority; this only decides which buttons to show.
export const NEXT_STATUSES: Record<CampaignStatus, readonly CampaignStatus[]> = {
  draft: ['in_review'],
  in_review: ['draft', 'approved'],
  approved: ['active'],
  active: ['paused', 'completed'],
  paused: ['active', 'completed'],
  completed: [],
};

const EDITABLE_KEYS = [
  'title',
  'objective',
  'strategy',
  'platforms',
  'budgetCents',
  'budgetCurrency',
  'startsOn',
  'endsOn',
  'contentLanguage',
] as const satisfies readonly (keyof CampaignInput)[];

export function isCampaignDirty(saved: Campaign, draft: CampaignInput): boolean {
  return EDITABLE_KEYS.some((key) => JSON.stringify(saved[key]) !== JSON.stringify(draft[key]));
}

export function campaignErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  switch (error.code) {
    case 'version_conflict':
      return 'This campaign was changed by someone else. Reload it to see the latest version before saving.';
    case 'read_only':
      return 'This campaign is completed and can no longer be edited.';
    case 'forbidden':
      return 'You do not have permission to do that.';
    case 'invalid_request':
      return error.message;
    case 'validation_failed':
      return 'Some fields are invalid. Check the form and try again.';
    case 'not_found':
      return 'This campaign could not be found.';
    default:
      return error.message || 'Something went wrong. Please try again.';
  }
}
