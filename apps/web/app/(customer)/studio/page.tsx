import { StudioPanel } from '../../../src/studio/StudioPanel';
import { buildStudioView, type StudioType } from '../../../src/studio/studio-view';

// Stub data until the content-type registry is served over the API. Every type is unverified, so the Studio offers none.
const STUB_TYPES: StudioType[] = [
  { id: 'short_form_video', label: 'Short-form video (Reels, TikTok, Shorts)', pathVerified: false },
  { id: 'animated_social_post', label: 'Animated social posts and stories', pathVerified: false },
  { id: 'motion_graphics', label: 'Motion graphics', pathVerified: false },
];

export default function StudioPage() {
  return <StudioPanel view={buildStudioView(STUB_TYPES, new Set(STUB_TYPES.map((t) => t.id)))} />;
}
