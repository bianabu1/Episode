import { AnalyticsPanel } from '../../../src/analytics/AnalyticsPanel';
import { buildAnalyticsView } from '../../../src/analytics/analytics-view';

// Stub values until the analytics API serves live metrics. Missing inputs and unsupported metrics are shown as such.
export default function AnalyticsPage() {
  return (
    <AnalyticsPanel
      view={buildAnalyticsView(
        [
          { name: 'usage_adoption', formula: 'active_users / seats', inputs: ['active_users', 'seats'], value: 0.6 },
          { name: 'engagement_rate', formula: 'engagement / impressions', inputs: ['engagement', 'impressions'], value: null },
        ],
        [
          { metric: 'views', value: 1200, source: 'instagram', freshness: 'fresh', explanation: null },
          { metric: 'conversions', value: null, source: null, freshness: null, explanation: 'instagram does not provide conversions' },
        ],
      )}
    />
  );
}
