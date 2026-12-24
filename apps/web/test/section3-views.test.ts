import { describe, expect, it } from 'vitest';
import { buildPublishingView, type PublishingPost } from '../src/publishing/publishing-view';
import { buildAnalyticsView } from '../src/analytics/analytics-view';
import { buildBuilderView } from '../src/workflows/builder-view';

// EP-0803, EP-0805, EP-0703: each screen shows its state honestly: blocked reasons, absent metrics, and problems that block publish.

describe('Publishing Center view (EP-0803)', () => {
  const posts: PublishingPost[] = [
    { id: 'late', title: 'Late', channel: 'instagram', state: 'scheduled', scheduledAtUtc: '2026-06-03T10:00:00Z', blockedReason: null },
    { id: 'early', title: 'Early', channel: 'instagram', state: 'scheduled', scheduledAtUtc: '2026-06-02T10:00:00Z', blockedReason: null },
    { id: 'blocked', title: 'Blocked', channel: 'tiktok', state: 'not_published', scheduledAtUtc: null, blockedReason: 'gates not passed: art_review' },
  ];

  it('orders scheduled posts by time and shows the reason a post is blocked', () => {
    const view = buildPublishingView(posts);
    expect(view.columns.find((c) => c.state === 'scheduled')!.posts.map((p) => p.id)).toEqual(['early', 'late']);
    expect(view.columns.find((c) => c.state === 'not_published')!.posts[0]!.reason).toBe('gates not passed: art_review');
  });

  it('allows editing only before publication', () => {
    const view = buildPublishingView([...posts, { id: 'live', title: 'Live', channel: 'x', state: 'published', scheduledAtUtc: null, blockedReason: null }]);
    expect(view.columns.find((c) => c.state === 'published')!.posts[0]!.editable).toBe(false);
    expect(view.columns.find((c) => c.state === 'scheduled')!.posts[0]!.editable).toBe(true);
  });
});

describe('Analytics Center view (EP-0805)', () => {
  it('shows a missing input as unavailable rather than as zero', () => {
    const view = buildAnalyticsView(
      [{ name: 'engagement_rate', formula: 'engagement / impressions', inputs: ['engagement', 'impressions'], value: null }],
      [],
    );
    expect(view.indicators[0]!.display).toBe('Not available: an input is missing');
  });

  it('keeps an unsupported metric as absent, with its explanation', () => {
    const view = buildAnalyticsView([], [{ metric: 'conversions', value: null, source: null, freshness: null, explanation: 'instagram does not provide conversions' }]);
    expect(view.metrics[0]!.explanation).toBe('instagram does not provide conversions');
  });
});

describe('Workflow builder view (EP-0703)', () => {
  const nodes = [
    { id: 'brief', type: 'task', owner: 'lead', dependsOn: [], approvalRule: 'none' },
    { id: 'quality', type: 'quality_gate', owner: 'qa', dependsOn: ['brief'], approvalRule: 'owner' },
  ];

  it('marks gate nodes and shows what each node follows', () => {
    const view = buildBuilderView(nodes, []);
    expect(view.nodes.map((n) => [n.id, n.after, n.gate])).toEqual([
      ['brief', 'start', false],
      ['quality', 'brief', true],
    ]);
    expect(view.canPublish).toBe(true);
  });

  it('blocks publishing while the API reports problems', () => {
    const view = buildBuilderView(nodes, ['workflow contains a cycle']);
    expect(view.canPublish).toBe(false);
    expect(view.problems).toEqual(['workflow contains a cycle']);
  });
});
