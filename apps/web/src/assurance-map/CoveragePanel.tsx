import { Card } from '../components/ui/Card';
import { type CoverageRow } from './coverage-view';

export function CoveragePanel({ rows }: { rows: readonly CoverageRow[] }) {
  return (
    <section aria-labelledby="coverage-heading">
      <h1 id="coverage-heading">Coverage map</h1>
      <Card>
        <ul>
          {rows.map((r) => (
            <li key={r.id}>
              {r.name}: <strong>{r.status}</strong>
              {r.ageDays !== null && <span> · evidence {r.ageDays} days old</span>}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
