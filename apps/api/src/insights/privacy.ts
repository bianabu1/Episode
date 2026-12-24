// Aggregate privacy (EP-1004, guide section 10). Cross-customer insights are published only for groups that span at least
// MIN_TENANTS_PER_GROUP organizations, and they carry no tenant identifiers or free text. Text that looks like an email
// address or a link is treated as identifiable and removed before aggregation. Private content is never used for
// cross-customer reuse or training unless the record carries a documented lawful basis and the customer has not opted out.

export const MIN_TENANTS_PER_GROUP = 5;

export interface InsightRecord {
  tenantId: string;
  segment: string;
  metricValue: number;
  note: string; // free text, may contain identifiable content
}

const IDENTIFIABLE = [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, /https?:\/\/\S+/i];

export function looksIdentifiable(text: string): boolean {
  return IDENTIFIABLE.some((pattern) => pattern.test(text));
}

export interface AggregateInsight {
  segment: string;
  tenantCount: number;
  averageValue: number;
}

// Only groups that span enough tenants are published, and no record's note reaches the output.
export function aggregateAcrossTenants(records: readonly InsightRecord[]): AggregateInsight[] {
  const bySegment = new Map<string, InsightRecord[]>();
  for (const record of records) {
    if (looksIdentifiable(record.note)) continue; // identifiable notes are dropped before aggregation
    bySegment.set(record.segment, [...(bySegment.get(record.segment) ?? []), record]);
  }
  return [...bySegment.entries()]
    .map(([segment, rows]) => ({
      segment,
      tenantCount: new Set(rows.map((r) => r.tenantId)).size,
      averageValue: rows.reduce((sum, r) => sum + r.metricValue, 0) / rows.length,
    }))
    .filter((group) => group.tenantCount >= MIN_TENANTS_PER_GROUP)
    .sort((a, b) => a.segment.localeCompare(b.segment));
}

export interface PrivateAsset {
  tenantId: string;
  lawfulBasis: string | null; // documented basis, or null
  optedOut: boolean;
}

export function allowedForCrossCustomerUse(asset: PrivateAsset): boolean {
  return asset.lawfulBasis !== null && asset.lawfulBasis.trim() !== '' && !asset.optedOut;
}
