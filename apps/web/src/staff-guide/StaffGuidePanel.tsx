import { Card } from '../components/ui/Card';
import { type StaffGuideView } from './staff-guide-view';

export function StaffGuidePanel({ view }: { view: StaffGuideView }) {
  return (
    <section aria-labelledby="staff-guide-heading">
      <h1 id="staff-guide-heading">Staff Guide metrics</h1>
      <Card>
        <ul>
          <li>Answered with a source: {view.answerRate}</li>
          <li>Unanswered: {view.unansweredRate}</li>
          <li>Rated 2 or lower: {view.lowRatedRate}</li>
        </ul>
      </Card>
    </section>
  );
}
