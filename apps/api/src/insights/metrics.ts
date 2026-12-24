// Metrics ingestion and insight indicators (EP-0804 and EP-1002, guide section 8 and 10). A metric is pulled only if the
// platform provides it. Each value carries its source, retrieval time and freshness. A metric the platform does not
// provide is absent, with an explanation, and is never estimated. Each indicator documents its formula and its inputs.

export const METRICS = ['views', 'impressions', 'engagement', 'clicks', 'ctr', 'leads', 'conversions'] as const;
export type Metric = (typeof METRICS)[number];

export const FRESH_WINDOW_HOURS = 24;

export interface MetricValue {
  metric: Metric;
  value: number;
  source: string;
  retrievedAt: string;
  freshness: 'fresh' | 'stale';
}

export interface IngestResult {
  values: MetricValue[];
  absent: Array<{ metric: Metric; explanation: string }>;
}

export function ingestMetrics(input: {
  platform: string;
  supported: ReadonlySet<Metric>;
  raw: Partial<Record<Metric, number>>;
  retrievedAt: Date;
  now: Date;
}): IngestResult {
  const values: MetricValue[] = [];
  const absent: IngestResult['absent'] = [];
  const ageHours = (input.now.getTime() - input.retrievedAt.getTime()) / 3_600_000;
  for (const metric of METRICS) {
    if (!input.supported.has(metric)) {
      absent.push({ metric, explanation: `${input.platform} does not provide ${metric}` });
      continue;
    }
    const value = input.raw[metric];
    if (value === undefined) {
      absent.push({ metric, explanation: `${input.platform} returned no ${metric} for this period` });
      continue;
    }
    values.push({
      metric,
      value,
      source: input.platform,
      retrievedAt: input.retrievedAt.toISOString(),
      freshness: ageHours <= FRESH_WINDOW_HOURS ? 'fresh' : 'stale',
    });
  }
  return { values, absent };
}

// An indicator is a named calculation. It always states its formula and the inputs it reads, so it can be audited.
export interface Indicator {
  name: string;
  formula: string;
  inputs: readonly string[];
  value: number | null; // null when an input is missing, never a guess
}

export function usageAdoption(input: { activeUsers: number | null; seats: number | null }): Indicator {
  const value = input.activeUsers === null || input.seats === null || input.seats === 0 ? null : input.activeUsers / input.seats;
  return { name: 'usage_adoption', formula: 'active_users / seats', inputs: ['active_users', 'seats'], value };
}

export function engagementRate(input: { engagement: number | null; impressions: number | null }): Indicator {
  const value = input.engagement === null || input.impressions === null || input.impressions === 0 ? null : input.engagement / input.impressions;
  return { name: 'engagement_rate', formula: 'engagement / impressions', inputs: ['engagement', 'impressions'], value };
}
