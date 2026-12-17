import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Badge } from '../src/components/ui/Badge.tsx';
import { Button } from '../src/components/ui/Button.tsx';

describe('Button', () => {
  it('renders a primary button with type="button" by default', () => {
    const html = renderToStaticMarkup(createElement(Button, null, 'Save'));
    expect(html).toBe('<button type="button" class="ep-button">Save</button>');
  });

  it('adds the variant class and keeps an explicit submit type', () => {
    const html = renderToStaticMarkup(
      createElement(Button, { variant: 'ghost', type: 'submit' }, 'Go'),
    );
    expect(html).toBe('<button type="submit" class="ep-button ep-button--ghost">Go</button>');
  });
});

describe('Badge', () => {
  it('pairs a hidden glyph with a text label so status is not color-only', () => {
    const html = renderToStaticMarkup(createElement(Badge, { tone: 'danger', children: 'Failed' }));
    expect(html).toContain('<span aria-hidden="true">✕</span>Failed');
    expect(html).toContain('class="ep-badge ep-badge--danger"');
  });
});
