import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

// Each tone pairs a glyph with its label so status is never conveyed by color alone.
const GLYPHS: Record<BadgeTone, string> = {
  neutral: '•',
  success: '✓',
  warning: '!',
  danger: '✕',
  info: 'i',
};

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={`ep-badge ep-badge--${tone}`}>
      <span aria-hidden="true">{GLYPHS[tone]}</span>
      {children}
    </span>
  );
}
