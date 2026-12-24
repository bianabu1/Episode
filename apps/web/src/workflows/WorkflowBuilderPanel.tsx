import { Card } from '../components/ui/Card';
import { type BuilderView } from './builder-view';

export function WorkflowBuilderPanel({ view }: { view: BuilderView }) {
  return (
    <section aria-labelledby="builder-heading">
      <h1 id="builder-heading">Workflow builder</h1>
      {view.problems.length > 0 && (
        <ul role="alert" className="ep-error">
          {view.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <Card>
        <ol>
          {view.nodes.map((n) => (
            <li key={n.id}>
              <strong>{n.id}</strong> · {n.type}
              {n.gate && <span> (gate)</span>} · owner {n.owner} · after {n.after} · approval {n.approval}
            </li>
          ))}
        </ol>
      </Card>
      <p>{view.canPublish ? 'Ready to publish.' : 'Fix the problems above before publishing.'}</p>
    </section>
  );
}
