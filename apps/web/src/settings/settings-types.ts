// Mirrors the API shapes in apps/api/src/settings/settings-store.ts. The web app cannot import API code.
export const DATE_FORMAT_OPTIONS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
export type DateFormat = (typeof DATE_FORMAT_OPTIONS)[number];

export const DATA_REQUEST_KIND_OPTIONS = ['export', 'deletion'] as const;
export type DataRequestKind = (typeof DATA_REQUEST_KIND_OPTIONS)[number];

export interface OrganizationSettings {
  timeZone: string;
  dateFormat: DateFormat;
  contentLanguage: string;
}

export interface DataRequest {
  requestId: string;
  kind: DataRequestKind;
  status: 'pending';
  createdAt: string;
}
