import { Card } from '../components/ui/Card';
import { type ExecutiveTile } from './executive-view';

export function ExecutivePanel({ tiles }: { tiles: readonly ExecutiveTile[] }) {
  return (
    <section aria-labelledby="executive-heading">
      <h1 id="executive-heading">Executive overview</h1>
      <div className="ep-executive-tiles">
        {tiles.map((t) => (
          <Card key={t.label}>
            <h2>{t.label}</h2>
            <p data-attention={t.attention ? 'true' : 'false'}>{t.display}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}
