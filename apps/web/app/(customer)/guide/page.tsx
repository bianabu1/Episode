import { GuidePanel } from '../../../src/guide-ui/GuidePanel';
import { buildGuideView } from '../../../src/guide-ui/guide-view';

// Stub answer and actions until the Guide service serves live, sourced answers (EP-0511).
export default function GuidePage() {
  return (
    <GuidePanel
      view={buildGuideView(
        { text: 'Exports are under Settings.', sources: [{ title: 'Exports', url: '/help/exports' }] },
        [{ type: 'navigate', label: 'Open settings', allowed: true, neverByBot: false }],
      )}
    />
  );
}
