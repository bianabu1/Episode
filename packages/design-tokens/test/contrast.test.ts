import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/contrast.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const { themes } = JSON.parse(
  readFileSync(join(repoRoot, 'design', 'tokens', 'color.json'), 'utf8'),
) as { themes: Record<string, Record<string, string>> };

const SURFACES = ['bg.canvas', 'bg.surface', 'bg.raised', 'bg.elevated', 'bg.overlay'];
const TEXT_TOKENS = [
  'text.primary',
  'text.secondary',
  'text.tertiary',
  'brand.text',
  'accent.creative',
  'success',
  'warning',
  'danger',
  'info',
];
const UI_TOKENS = ['border.control', 'focus.ring'];
const WHITE = '#FFFFFF';

it('computes the WCAG maximum contrast of 21:1 for black on white', () => {
  expect(contrastRatio(WHITE, '#000000')).toBeCloseTo(21, 5);
});

describe.each(Object.keys(themes))('%s theme contrast', (themeName) => {
  const theme = themes[themeName] ?? {};
  const token = (name: string): string => {
    const value = theme[`ep.color.${name}`];
    if (!value) throw new Error(`Missing token ep.color.${name} in ${themeName}`);
    return value;
  };

  it.each(TEXT_TOKENS.flatMap((text) => SURFACES.map((surface) => [text, surface])))(
    'text %s meets 4.5:1 on %s',
    (text, surface) => {
      expect(contrastRatio(token(text), token(surface))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(UI_TOKENS.flatMap((ui) => SURFACES.map((surface) => [ui, surface])))(
    'non-text %s meets 3:1 on %s',
    (ui, surface) => {
      expect(contrastRatio(token(ui), token(surface))).toBeGreaterThanOrEqual(3);
    },
  );

  it('primary button label (on-brand on brand) meets 4.5:1', () => {
    expect(contrastRatio(token('on-brand'), token('brand.default'))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(token('on-brand'), token('brand.hover'))).toBeGreaterThanOrEqual(4.5);
  });
});
