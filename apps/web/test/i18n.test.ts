import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ContentBlock } from '../src/components/content/ContentBlock.tsx';
import { contentDirection, firstStrongDirection } from '../src/i18n/direction.ts';
import { formatCurrency, formatDate } from '../src/i18n/format.ts';
import { t } from '../src/i18n/glossary.ts';

describe('glossary t()', () => {
  it('returns fixed wording when no parameters are needed', () => {
    expect(t('nav.overview')).toBe('Overview');
  });

  it('substitutes named placeholders', () => {
    expect(t('list.summary', { count: 3 })).toBe('3 items');
  });

  it('throws when a placeholder has no value', () => {
    expect(() => t('list.summary', {})).toThrow(/Missing glossary parameter "count"/);
  });
});

describe('firstStrongDirection', () => {
  it('detects Hebrew and Arabic as rtl', () => {
    expect(firstStrongDirection('שלום עולם')).toBe('rtl');
    expect(firstStrongDirection('مرحبا')).toBe('rtl');
  });

  it('detects Latin text as ltr', () => {
    expect(firstStrongDirection('Hello')).toBe('ltr');
  });

  it('uses the first strong character in mixed text', () => {
    expect(firstStrongDirection('שלום Campaign')).toBe('rtl');
    expect(firstStrongDirection('Campaign שלום')).toBe('ltr');
  });

  it('returns null when there are no letters', () => {
    expect(firstStrongDirection('123 !!')).toBeNull();
  });
});

describe('contentDirection', () => {
  it('lets a declared RTL locale win over the text', () => {
    expect(contentDirection('he-IL', 'Hello')).toBe('rtl');
  });

  it('lets a declared LTR locale win over the text', () => {
    expect(contentDirection('en-GB', 'שלום')).toBe('ltr');
  });

  it('falls back to the text when no locale is declared', () => {
    expect(contentDirection(null, 'שלום')).toBe('rtl');
    expect(contentDirection(null, '')).toBe('ltr');
  });
});

describe('locale-aware formatting', () => {
  const date = new Date(Date.UTC(2024, 0, 15, 12));

  it('formats dates for the content locale', () => {
    const options: Intl.DateTimeFormatOptions = { timeZone: 'UTC', dateStyle: 'medium' };
    expect(formatDate(date, 'en-US', options)).toBe('Jan 15, 2024');
    expect(formatDate(date, 'he-IL', options)).not.toBe('Jan 15, 2024');
  });

  it('formats currency from major units', () => {
    expect(formatCurrency(12.5, 'USD', 'en-US')).toBe('$12.50');
  });
});

describe('ContentBlock', () => {
  it('renders Hebrew content as rtl with its language tag', () => {
    const html = renderToStaticMarkup(createElement(ContentBlock, { text: 'שלום', locale: 'he' }));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('lang="he"');
    expect(html).toContain('class="ep-content"');
  });

  it('renders English content as ltr without a language tag when no locale is given', () => {
    const html = renderToStaticMarkup(createElement(ContentBlock, { text: 'Hello' }));
    expect(html).toContain('dir="ltr"');
    expect(html).not.toContain('lang=');
  });
});
