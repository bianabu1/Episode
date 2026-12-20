import type { ApiClient } from '../lib/api-client';
import type { OrganizationSummary } from '../campaigns/campaign-types';
import type { AssetDuplicateMatch, AssetListItem, AssetRightsStatus, AssetType } from './asset-types';

export interface AssetListFilter {
  assetType?: string;
  tag?: string;
  query?: string;
}

export interface AssetCreateBody {
  folder?: string;
  title: string;
  tags?: string[];
  rightsStatus?: AssetRightsStatus;
  assetType: string;
  metadata: Record<string, string | number | boolean>;
  contentBase64: string;
}

export interface AssetVersionBody {
  expectedVersion: number;
  contentBase64: string;
}

export interface AssetClient {
  listOrganizations(): Promise<OrganizationSummary[]>;
  listAssetTypes(): Promise<AssetType[]>;
  list(orgId: string, filter?: AssetListFilter): Promise<AssetListItem[]>;
  duplicates(orgId: string, sha256: string): Promise<AssetDuplicateMatch[]>;
  create(orgId: string, body: AssetCreateBody): Promise<{ assetId: string; versionId: string; version: number }>;
  addVersion(orgId: string, assetId: string, body: AssetVersionBody): Promise<{ versionId: string; version: number }>;
  archive(orgId: string, assetId: string): Promise<void>;
}

function assetsPath(orgId: string): string {
  return `/organizations/${encodeURIComponent(orgId)}/assets`;
}

export function createAssetClient(api: ApiClient): AssetClient {
  return {
    async listOrganizations() {
      const { organizations } = await api.get<{ organizations: OrganizationSummary[] }>('/organizations');
      return organizations;
    },

    async listAssetTypes() {
      const { assetTypes } = await api.get<{ assetTypes: AssetType[] }>('/asset-types');
      return assetTypes;
    },

    async list(orgId, filter = {}) {
      const params = new URLSearchParams();
      if (filter.assetType) params.set('type', filter.assetType);
      if (filter.tag) params.set('tag', filter.tag);
      if (filter.query) params.set('q', filter.query);
      const query = params.toString();
      const { assets } = await api.get<{ assets: AssetListItem[] }>(
        `${assetsPath(orgId)}${query ? `?${query}` : ''}`,
      );
      return assets;
    },

    async duplicates(orgId, sha256) {
      const params = new URLSearchParams({ sha256 });
      const { matches } = await api.get<{ matches: AssetDuplicateMatch[] }>(
        `${assetsPath(orgId)}/duplicates?${params.toString()}`,
      );
      return matches;
    },

    create(orgId, body) {
      return api.post<{ assetId: string; versionId: string; version: number }>(assetsPath(orgId), body);
    },

    addVersion(orgId, assetId, body) {
      return api.post<{ versionId: string; version: number }>(
        `${assetsPath(orgId)}/${encodeURIComponent(assetId)}/versions`,
        body,
      );
    },

    async archive(orgId, assetId) {
      await api.post<{ ok: true }>(`${assetsPath(orgId)}/${encodeURIComponent(assetId)}/archive`, {});
    },
  };
}
