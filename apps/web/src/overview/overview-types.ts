// Mirrors the response of GET /organizations/:orgId/overview (apps/api/src/overview/overview-store.ts).
// The web app cannot import API code, so the shape is kept in sync by hand.
export const OVERVIEW_CAMPAIGN_STATUSES = ['draft', 'in_review', 'approved', 'active', 'paused', 'completed'] as const;

export type OverviewCampaignStatus = (typeof OVERVIEW_CAMPAIGN_STATUSES)[number];

export interface ExecutiveOverview {
  campaigns: Record<OverviewCampaignStatus, number>;
  assets: {
    awaitingReview: number;
    needsRevision: number;
    approved: number;
  };
  unreadNotifications: number;
}
