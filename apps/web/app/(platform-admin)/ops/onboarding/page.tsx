import { FunnelPanel } from '../../../../src/onboarding-analytics/FunnelPanel';
import { buildFunnelView } from '../../../../src/onboarding-analytics/funnel-view';

// Stub funnel until onboarding events are connected.
export default function OnboardingPage() {
  return (
    <FunnelPanel
      rows={buildFunnelView([
        { name: 'signed up', reached: 100 },
        { name: 'created campaign', reached: 60 },
        { name: 'approved asset', reached: null },
      ])}
    />
  );
}
