import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GuidePanel } from '../src/guide-ui/GuidePanel';
import { buildGuideView } from '../src/guide-ui/guide-view';

// EP-0513 accessibility: the answer is announced politely, the panel is labelled, and the layout is set for mobile or desktop.
describe('guide panel accessibility (EP-0513)', () => {
  const answer = buildGuideView({ text: 'Exports are under Settings.', sources: [{ title: 'Exports', url: '/help/exports' }] }, []);

  it('announces the answer in a polite live region inside a labelled landmark', () => {
    const html = renderToStaticMarkup(createElement(GuidePanel, { view: answer }));
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-label="Guide"');
    expect(html).toContain('Exports are under Settings.');
  });

  it('defaults to the desktop panel and renders the mobile bottom sheet when asked', () => {
    expect(renderToStaticMarkup(createElement(GuidePanel, { view: answer }))).toContain('data-layout="panel"');
    expect(renderToStaticMarkup(createElement(GuidePanel, { view: answer, layout: 'sheet' }))).toContain('data-layout="sheet"');
  });

  it('shows the "I don\u2019t know" answer without sources and no action buttons', () => {
    const unknown = buildGuideView(null, [{ type: 'navigate', label: 'Open settings', allowed: true, neverByBot: false }]);
    const html = renderToStaticMarkup(createElement(GuidePanel, { view: unknown }));
    expect(html).toContain('role="note"');
    expect(html).not.toContain('Open settings');
  });
});
