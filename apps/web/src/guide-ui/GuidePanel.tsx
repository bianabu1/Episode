import { Card } from '../components/ui/Card';
import { type GuideView } from './guide-view';

export function GuidePanel({ view }: { view: GuideView }) {
  return (
    <aside aria-label="Guide" className="ep-guide-panel">
      <Card>
        <p>{view.body}</p>
        {view.notice && <p role="note">{view.notice}</p>}
        {view.sources.length > 0 && (
          <ul aria-label="Sources">
            {view.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url}>{s.title}</a>
              </li>
            ))}
          </ul>
        )}
        {view.actions.length > 0 && (
          <ul aria-label="Actions">
            {view.actions.map((a) => (
              <li key={`${a.type}-${a.label}`}>
                <button type="button">{a.label}</button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </aside>
  );
}
