import type { OrganizationSummary } from "../campaigns/campaign-types";

export type { OrganizationSummary };

export type AssetRightsStatus = "owned" | "licensed" | "client_supplied" | "unknown";

export const ASSET_RIGHTS_STATUSES: readonly AssetRightsStatus[] = [
  "owned",
  "licensed",
  "client_supplied",
  "unknown",
];

export interface AssetTypeField {
  key: string;
  label: string;
  type: "text" | "number" | "boolean" | "select";
  required: boolean;
  maxLength?: number;
  options?: string[];
}

export interface AssetType {
  key: string;
  label: string;
  category: string;
  fields: AssetTypeField[];
}

export type AssetMetadataValue = string | number | boolean;

export interface AssetListItem {
  assetId: string;
  folder: string;
  title: string;
  kind: string;
  assetType: string;
  metadata: Record<string, AssetMetadataValue>;
  tags: string[];
  rightsStatus: AssetRightsStatus;
  status: "active" | "archived";
  currentVersion: number;
  updatedAt: string;
}

export interface AssetDuplicateMatch {
  assetId: string;
  title: string;
  assetType: string;
  status: string;
  currentVersion: number;
  createdAt: string;
}
