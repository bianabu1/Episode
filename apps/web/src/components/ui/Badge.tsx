import { type BadgeTone, type StatusKey, statusEntry } from '../../status/registry.ts';

// Each tone pairs a glyph with its label so status is never conveyed by color alone.
const GLYPHS: Record<BadgeTone, string> = {
  neutral: '•',
  success: '✓',
  warning: '!',
  danger: '✕',
  info: 'i',
};

// The single status badge (blueprint 30.7). Label and tone come from the status registry.
export function Badge({ status }: { status: StatusKey }) {
  const { label, tone } = statusEntry(status);
  return (
    <span className={`ep-badge ep-badge--${tone}`}>
      <span aria-hidden="true">{GLYPHS[tone]}</span>
      {label}
    </span>
  );
}
