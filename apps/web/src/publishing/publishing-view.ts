// Publishing Center view model (EP-0803). Groups posts by where they stand, and gives the reason a post is blocked, so nothing is
// hidden. Platform names are shown only as the channel the owner configured. Published items are read-only.

export type PostState = 'draft' | 'awaiting_approval' | 'scheduled' | 'published' | 'not_published' | 'failed';

export interface PublishingPost {
  id: string;
  title: string;
  channel: string;
  state: PostState;
  scheduledAtUtc: string | null;
  blockedReason: string | null; // set when the pipeline refused the post (for example, a gate has not passed)
}

export interface PublishingView {
  columns: Array<{ state: PostState; label: string; posts: Array<{ id: string; title: string; channel: string; when: string | null; reason: string | null; editable: boolean }> }>;
}

const LABELS: Record<PostState, string> = {
  draft: 'Draft',
  awaiting_approval: 'Awaiting approval',
  scheduled: 'Scheduled',
  published: 'Published',
  not_published: 'Not published',
  failed: 'Failed',
};

const ORDER: PostState[] = ['draft', 'awaiting_approval', 'scheduled', 'published', 'not_published', 'failed'];

export function buildPublishingView(posts: readonly PublishingPost[]): PublishingView {
  return {
    columns: ORDER.map((state) => ({
      state,
      label: LABELS[state],
      posts: posts
        .filter((p) => p.state === state)
        .sort((a, b) => (a.scheduledAtUtc ?? '').localeCompare(b.scheduledAtUtc ?? ''))
        .map((p) => ({
          id: p.id,
          title: p.title,
          channel: p.channel,
          when: p.scheduledAtUtc,
          reason: p.blockedReason,
          editable: state === 'draft' || state === 'awaiting_approval' || state === 'scheduled',
        })),
    })),
  };
}
