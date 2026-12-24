import { PublishingPanel } from '../../../src/publishing/PublishingPanel';
import { buildPublishingView, type PublishingPost } from '../../../src/publishing/publishing-view';

// Stub posts until the publishing API serves the live queue.
const STUB_POSTS: PublishingPost[] = [
  { id: 'p1', title: 'Spring launch teaser', channel: 'instagram', state: 'scheduled', scheduledAtUtc: '2026-06-02T10:00:00Z', blockedReason: null },
  { id: 'p2', title: 'Product explainer', channel: 'tiktok', state: 'not_published', scheduledAtUtc: null, blockedReason: 'gates not passed: art_review' },
  { id: 'p3', title: 'Behind the scenes', channel: 'instagram', state: 'draft', scheduledAtUtc: null, blockedReason: null },
];

export default function PublishingPage() {
  return <PublishingPanel view={buildPublishingView(STUB_POSTS)} />;
}
