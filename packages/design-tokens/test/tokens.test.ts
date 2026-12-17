import { describe, expect, it } from 'vitest';
import { findRawValues } from '../src/check.ts';
import { buildCss, toCssVar } from '../src/generate.ts';

describe('findRawValues', () => {
  it('flags raw hex colors, pixel and millisecond values with line numbers', () => {
    const source = 'ok\ncolor: #5B4BEA;\npadding: 12px;\ntransition: 200ms;';
    expect(findRawValues(source)).toEqual([
      { line: 2, rule: 'raw hex color', text: '#5B4BEA' },
      { line: 3, rule: 'raw pixel value', text: '12px' },
      { line: 4, rule: 'raw millisecond value', text: '200ms' },
    ]);
  });

  it('accepts token references and rem values', () => {
    expect(findRawValues('color: var(--ep-color-text-primary); padding: 1rem;')).toEqual([]);
  });
});

describe('buildCss', () => {
  const color = {
    themes: {
      dark: { 'ep.color.bg.canvas': '#0A0C12' },
      light: { 'ep.color.bg.canvas': '#F5F6FA' },
    },
  };
  const typography = { 'ep.font.size.body': { size: '14px', lineHeight: '21px', weight: 400 } };

  it('emits dark defaults on :root and light overrides on the light data-theme selector', () => {
    const css = buildCss(color, typography);
    expect(css).toContain(':root {\n  --ep-color-bg-canvas: #0A0C12;');
    expect(css).toContain(':root[data-theme="light"] {\n  --ep-color-bg-canvas: #F5F6FA;');
    expect(css).toContain('--ep-font-size-body-line-height: 21px;');
  });

  it('converts dotted token names to CSS custom property names', () => {
    expect(toCssVar('ep.color.focus.ring')).toBe('--ep-color-focus-ring');
  });

  it('emits scale tokens on :root and zeroes motion durations under reduced motion', () => {
    const scale = { 'ep.space.4': '16px', 'ep.motion.duration.base': '200ms' };
    const css = buildCss(color, typography, scale);
    expect(css).toContain('  --ep-space-4: 16px;');
    expect(css).toContain(
      '@media (prefers-reduced-motion: reduce) {\n  :root {\n    --ep-motion-duration-base: 0ms;\n  }\n}',
    );
  });
});
