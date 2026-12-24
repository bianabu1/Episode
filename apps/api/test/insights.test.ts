import { describe, expect, it } from 'vitest';
import { type InsightRecord, MIN_TENANTS_PER_GROUP, aggregateAcrossTenants, allowedForCrossCustomerUse } from '../src/insights/privacy.ts';
import { engagementRate, ingestMetrics, usageAdoption } from '../src/insights/metrics.ts';

// EP-0804, EP-1002, EP-1004: unsupported metrics are absent with an explanation, indicators name their formulas, and a planted
// identifiable note never surfaces in another tenant's insight.

const now = new Date('2026-06-02T10:00:00Z');

describe('metrics ingestion and indicators (EP-0804, EP-1002)', () => {
  it('keeps only supported metrics, with source and freshness, and explains the absent ones', () => {
    const result = ingestMetrics({
      platform: 'instagram',
      supported: new Set(['views', 'impressions', 'engagement', 'clicks']),
      raw: { views: 1200, impressions: 3000, engagement: 210 },
      retrievedAt: new Date('2026-06-02T08:00:00Z'),
      now,
    });
    expect(result.values).toEqual([
      { metric: 'views', value: 1200, source: 'instagram', retrievedAt: '2026-06-02T08:00:00.000Z', freshness: 'fresh' },
      { metric: 'impressions', value: 3000, source: 'instagram', retrievedAt: '2026-06-02T08:00:00.000Z', freshness: 'fresh' },
      { metric: 'engagement', value: 210, source: 'instagram', retrievedAt: '2026-06-02T08:00:00.000Z', freshness: 'fresh' },
    ]);
    expect(result.absent).toEqual([
      { metric: 'clicks', explanation: 'instagram returned no clicks for this period' },
      { metric: 'ctr', explanation: 'instagram does not provide ctr' },
      { metric: 'leads', explanation: 'instagram does not provide leads' },
      { metric: 'conversions', explanation: 'instagram does not provide conversions' },
    ]);
  });

  it('labels data older than a day as stale rather than fresh', () => {
    const result = ingestMetrics({
      platform: 'tiktok',
      supported: new Set(['views']),
      raw: { views: 5 },
      retrievedAt: new Date('2026-05-30T10:00:00Z'),
      now,
    });
    expect(result.values[0]!.freshness).toBe('stale');
  });

  it('states the formula and inputs of each indicator, and returns null rather than guessing', () => {
    expect(usageAdoption({ activeUsers: 6, seats: 10 })).toEqual({
      name: 'usage_adoption',
      formula: 'active_users / seats',
      inputs: ['active_users', 'seats'],
      value: 0.6,
    });
    expect(engagementRate({ engagement: 10, impressions: null }).value).toBeNull();
  });
});

describe('aggregate privacy controls (EP-1004)', () => {
  const planted = 'Confidential launch: contact ceo@acme-secret.example or https://acme.example/private';

  it('never surfaces a planted identifiable note in another tenant\'s insight', () => {
    const records: InsightRecord[] = [
      { tenantId: 'acme', segment: 'video', metricValue: 40, note: planted },
      ...Array.from({ length: MIN_TENANTS_PER_GROUP - 1 }, (_, i): InsightRecord => ({ tenantId: `t-${i}`, segment: 'video', metricValue: 30, note: 'ok' })),
    ];
    const insights = aggregateAcrossTenants(records);
    expect(JSON.stringify(insights)).not.toContain('acme-secret');
    expect(JSON.stringify(insights)).not.toContain('Confidential');
  });

  it('publishes a group only when it spans enough tenants', () => {
    const few: InsightRecord[] = [
      { tenantId: 'a', segment: 'audio', metricValue: 10, note: '' },
      { tenantId: 'b', segment: 'audio', metricValue: 20, note: '' },
    ];
    expect(aggregateAcrossTenants(few)).toEqual([]);
    const many = Array.from({ length: MIN_TENANTS_PER_GROUP }, (_, i): InsightRecord => ({ tenantId: `t-${i}`, segment: 'audio', metricValue: 10 + i, note: '' }));
    expect(aggregateAcrossTenants(many)).toEqual([{ segment: 'audio', tenantCount: MIN_TENANTS_PER_GROUP, averageValue: 12 }]);
  });

  it('uses private content across customers only with a documented basis and no opt-out', () => {
    expect(allowedForCrossCustomerUse({ tenantId: 'a', lawfulBasis: null, optedOut: false })).toBe(false);
    expect(allowedForCrossCustomerUse({ tenantId: 'a', lawfulBasis: 'consent-2026-01', optedOut: true })).toBe(false);
    expect(allowedForCrossCustomerUse({ tenantId: 'a', lawfulBasis: 'consent-2026-01', optedOut: false })).toBe(true);
  });
});
