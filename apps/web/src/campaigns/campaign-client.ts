import type { ApiClient } from '../lib/api-client';
import type { Campaign, CampaignInput, CampaignStatus, OrganizationSummary } from './campaign-types';

export interface CampaignListFilter {
  status?: CampaignStatus;
  search?: string;
}

export interface CampaignCreateBody extends CampaignInput {
  accountId: string;
}

export interface CampaignUpdateBody extends Partial<CampaignInput> {
  expectedVersion: number;
}

export interface CampaignClient {
  listOrganizations(): Promise<OrganizationSummary[]>;
  list(orgId: string, filter?: CampaignListFilter): Promise<Campaign[]>;
  create(orgId: string, body: CampaignCreateBody): Promise<{ campaignId: string }>;
  get(orgId: string, campaignId: string): Promise<Campaign>;
  update(orgId: string, campaignId: string, body: CampaignUpdateBody): Promise<{ version: number }>;
  transition(
    orgId: string,
    campaignId: string,
    expectedVersion: number,
    to: CampaignStatus,
  ): Promise<{ version: number }>;
}

function campaignsPath(orgId: string): string {
  return `/organizations/${encodeURIComponent(orgId)}/campaigns`;
}

export function createCampaignClient(api: ApiClient): CampaignClient {
  return {
    async listOrganizations() {
      const { organizations } = await api.get<{ organizations: OrganizationSummary[] }>('/organizations');
      return organizations;
    },

    async list(orgId, filter = {}) {
      const params = new URLSearchParams();
      if (filter.status) params.set('status', filter.status);
      if (filter.search) params.set('search', filter.search);
      const query = params.toString();
      const { campaigns } = await api.get<{ campaigns: Campaign[] }>(
        `${campaignsPath(orgId)}${query ? `?${query}` : ''}`,
      );
      return campaigns;
    },

    create(orgId, body) {
      return api.post<{ campaignId: string }>(campaignsPath(orgId), body);
    },

    get(orgId, campaignId) {
      return api.get<Campaign>(`${campaignsPath(orgId)}/${encodeURIComponent(campaignId)}`);
    },

    update(orgId, campaignId, body) {
      return api.patch<{ version: number }>(`${campaignsPath(orgId)}/${encodeURIComponent(campaignId)}`, body);
    },

    transition(orgId, campaignId, expectedVersion, to) {
      return api.post<{ version: number }>(
        `${campaignsPath(orgId)}/${encodeURIComponent(campaignId)}/transitions`,
        { expectedVersion, to },
      );
    },
  };
}
