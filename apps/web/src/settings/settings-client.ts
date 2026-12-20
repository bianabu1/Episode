import type { ApiClient } from '../lib/api-client';
import type { DataRequest, DataRequestKind, OrganizationSettings } from './settings-types';

export interface SettingsClient {
  getSettings(orgId: string): Promise<OrganizationSettings>;
  saveSettings(orgId: string, settings: OrganizationSettings): Promise<void>;
  listDataRequests(orgId: string): Promise<DataRequest[]>;
  createDataRequest(orgId: string, kind: DataRequestKind): Promise<void>;
  revokeMemberSessions(orgId: string, userId: string): Promise<number>;
}

export function createSettingsClient(api: ApiClient): SettingsClient {
  const base = (orgId: string) => `/organizations/${encodeURIComponent(orgId)}`;

  return {
    getSettings(orgId) {
      return api.get<OrganizationSettings>(`${base(orgId)}/settings`);
    },

    async saveSettings(orgId, settings) {
      await api.put<void>(`${base(orgId)}/settings`, settings);
    },

    async listDataRequests(orgId) {
      const { requests } = await api.get<{ requests: DataRequest[] }>(`${base(orgId)}/data-requests`);
      return requests;
    },

    async createDataRequest(orgId, kind) {
      await api.post(`${base(orgId)}/data-requests`, { kind });
    },

    async revokeMemberSessions(orgId, userId) {
      const { revoked } = await api.post<{ revoked: number }>(
        `${base(orgId)}/members/${encodeURIComponent(userId)}/sessions/revoke`,
      );
      return revoked;
    },
  };
}
