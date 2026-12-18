// Mirrors the API's campaign contract (apps/api/src/campaigns). The web app cannot import API code,
// so keep these types in step with campaign-schema.ts and campaigns-store.ts.

export const CAMPAIGN_PLATFORMS = [
  'instagram',
  'facebook',
  'linkedin',
  'x',
  'tiktok',
  'youtube',
  'pinterest',
  'snapchat',
  'email',
  'web',
] as const;

export const CAMPAIGN_STATUSES = ['draft', 'in_review', 'approved', 'active', 'paused', 'completed'] as const;

export type CampaignPlatform = (typeof CAMPAIGN_PLATFORMS)[number];
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export interface CampaignInput {
  title: string;
  objective: string | null;
  strategy: string | null;
  platforms: CampaignPlatform[];
  budgetCents: number | null;
  budgetCurrency: string;
  startsOn: string | null;
  endsOn: string | null;
  contentLanguage: string;
}

export interface Campaign extends CampaignInput {
  campaignId: string;
  accountId: string;
  briefId: string | null;
  status: CampaignStatus;
  ownerId: string;
  version: number;
  updatedAt: string;
}

export interface OrganizationSummary {
  id: string;
  slug: string;
  name: string;
}
