import { Card } from '../components/ui/Card';
import { type GuideView } from './guide-view';

export type GuideLayout = 'panel' | 'sheet';

// The panel is a side panel on desktop and a bottom sheet on mobile (EP-0513). The layout is passed as data so the stylesheet can
// place it. The answer sits in a polite live region, so a screen reader announces it without taking focus.
export function GuidePanel({ view, layout = 'panel' }: { view: GuideView; layout?: GuideLayout }) {
  return (
    <aside aria-label="Guide" className="ep-guide-panel" data-layout={layout}>
      <Card>
        <p aria-live="polite">{view.body}</p>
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
