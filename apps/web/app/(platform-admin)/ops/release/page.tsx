import { ReleaseCenterPanel } from '../../../../src/release-centers/ReleaseCenterPanel';
import { buildReleaseCenterView } from '../../../../src/release-centers/release-center-view';

// Stub release candidate until the CI feed is connected (EP-1106).
export default function ReleasePage() {
  return (
    <ReleaseCenterPanel
      view={buildReleaseCenterView({
        commit: 'pending',
        requiredChecks: ['unit', 'security-scan', 'plan-validation'],
        results: [],
        approvedBy: null,
      })}
    />
  );
}
