import { StaffGuidePanel } from '../../../../src/staff-guide/StaffGuidePanel';
import { buildStaffGuideView } from '../../../../src/staff-guide/staff-guide-view';

// Stub counts until the Guide metrics feed is connected.
export default function GuideMetricsPage() {
  return <StaffGuidePanel view={buildStaffGuideView({ questions: 40, answeredWithSource: 31, unanswered: 5, lowRated: 4 })} />;
}
