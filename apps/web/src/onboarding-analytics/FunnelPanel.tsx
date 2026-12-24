import { Card } from '../components/ui/Card';
import { type FunnelRow } from './funnel-view';

export function FunnelPanel({ rows }: { rows: readonly FunnelRow[] }) {
  return (
    <section aria-labelledby="onboarding-heading">
      <h1 id="onboarding-heading">Onboarding analytics</h1>
      <Card>
        <ol>
          {rows.map((r) => (
            <li key={r.name}>
              {r.name}: {r.reached} · drop {r.dropFromPrevious}
            </li>
          ))}
        </ol>
      </Card>
    </section>
  );
}
