import { Card } from '../components/ui/Card';
import { type AnalyticsView } from './analytics-view';

export function AnalyticsPanel({ view }: { view: AnalyticsView }) {
  return (
    <section aria-labelledby="analytics-heading">
      <h1 id="analytics-heading">Analytics Center</h1>
      <Card>
        <h2>Indicators</h2>
        <ul>
          {view.indicators.map((i) => (
            <li key={i.name}>
              <strong>{i.name}</strong>: {i.display} <small>({i.formula}; inputs: {i.inputs.join(', ')})</small>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2>Metrics</h2>
        <ul>
          {view.metrics.map((m) => (
            <li key={m.metric}>
              {m.value === null ? (
                <span>
                  {m.metric}: {m.explanation}
                </span>
              ) : (
                <span>
                  {m.metric}: {m.value} from {m.source} ({m.freshness})
                </span>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
