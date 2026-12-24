import { Card } from '../components/ui/Card';
import { type ReleaseCenterView } from './release-center-view';

export function ReleaseCenterPanel({ view }: { view: ReleaseCenterView }) {
  return (
    <section aria-labelledby="release-heading">
      <h1 id="release-heading">Release centre</h1>
      <Card>
        <h2>Commit {view.commit}</h2>
        <ul>
          {view.rows.map((r) => (
            <li key={r.check}>
              {r.check}: {r.status}
            </li>
          ))}
        </ul>
        <p>Approval: {view.approval}</p>
        <p>{view.releasable ? 'Releasable.' : 'Blocked until every check passes and a person approves.'}</p>
      </Card>
    </section>
  );
}
