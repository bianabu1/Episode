import { Card } from '../components/ui/Card';
import { type StudioView } from './studio-view';

export function StudioPanel({ view }: { view: StudioView }) {
  return (
    <section aria-labelledby="studio-heading">
      <h1 id="studio-heading">AI Creative Studio</h1>
      {view.emptyMessage && <p role="status">{view.emptyMessage}</p>}
      {view.offered.length > 0 && (
        <ul className="ep-studio-types">
          {view.offered.map((type) => (
            <li key={type.id}>
              <Card>
                <h2>{type.label}</h2>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
