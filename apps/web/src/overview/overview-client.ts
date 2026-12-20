import type { ApiClient } from '../lib/api-client';
import type { OrganizationSummary } from '../campaigns/campaign-types';
import type { ExecutiveOverview } from './overview-types';

export interface OverviewClient {
  listOrganizations(): Promise<OrganizationSummary[]>;
  getOverview(orgId: string): Promise<ExecutiveOverview>;
}

export function createOverviewClient(api: ApiClient): OverviewClient {
  return {
    async listOrganizations() {
      const { organizations } = await api.get<{ organizations: OrganizationSummary[] }>('/organizations');
      return organizations;
    },

    getOverview(orgId) {
      return api.get<ExecutiveOverview>(`/organizations/${encodeURIComponent(orgId)}/overview`);
    },
  };
}
