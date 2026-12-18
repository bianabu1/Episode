import { describe, expect, it } from 'vitest';
import { parseBrandProfile } from '../src/brand/brand-brain.ts';
import {
  attachWorkingTranslation,
  captureSourceText,
  contentLanguageFieldsSchema,
  detectLanguage,
  isContentLanguageTag,
  isSourceIntact,
  textDirection,
} from '../src/content-language/content-language.ts';

const VERIFIED_BY = '11111111-1111-4111-8111-111111111111';
const CAPTURED_AT = '2025-01-01T00:00:00.000Z';

const verified = (value: unknown) => ({
  status: 'verified',
  value,
  provenance: { source: 'user', capturedAt: CAPTURED_AT },
  verifiedBy: VERIFIED_BY,
  verifiedAt: CAPTURED_AT,
});

describe('content language tags', () => {
  it('accepts only canonical BCP-47 tags usable as content languages', () => {
    expect(isContentLanguageTag('en-US')).toBe(true);
    expect(isContentLanguageTag('he-IL')).toBe(true);
    expect(isContentLanguageTag('en-us')).toBe(false);
    expect(isContentLanguageTag('not a tag')).toBe(false);
    expect(isContentLanguageTag('und')).toBe(false);
    expect(isContentLanguageTag('x-private')).toBe(false);
    expect(isContentLanguageTag('en-x-private')).toBe(false);
  });

  it('rejects duplicate target locales', () => {
    expect(() =>
      contentLanguageFieldsSchema.parse({ contentLanguage: 'en-US', targetLocales: ['ar-SA', 'ar-SA'] }),
    ).toThrow();
  });
});

describe('language detection and direction', () => {
  it('identifies single-language scripts and leaves shared scripts undeclared', () => {
    expect(detectLanguage('שלום עולם').language).toBe('he');
    expect(detectLanguage('مرحبا بالعالم').language).toBe('ar');
    expect(detectLanguage('Launch our summer campaign').language).toBeNull();
  });

  it('applies direction per content container from the first strong letter', () => {
    expect(textDirection('مرحبا English')).toBe('rtl');
    expect(textDirection('English مرحبا')).toBe('ltr');
  });
});

describe('source text preservation', () => {
  it('keeps the original text unchanged and lets a brief be in a different language', () => {
    const brief = 'פרסום לקמפיין הקיץ';
    const source = captureSourceText(brief, 'he-IL');
    const translation = attachWorkingTranslation(source, { language: 'en-US', text: 'Summer campaign ad', kind: 'machine' });

    expect(source.original).toBe(brief);
    expect(source.language).toBe('he-IL');
    expect(translation.sourceSha256).toBe(source.sha256);
    expect(translation.language).toBe('en-US');
    expect(isSourceIntact(source, brief)).toBe(true);
    expect(isSourceIntact(source, 'Summer campaign ad')).toBe(false);
  });

  it('rejects a declared language that is not a canonical tag', () => {
    expect(() => captureSourceText('hello', 'EN')).toThrow(RangeError);
  });
});

describe('brand profile language facets', () => {
  it('accepts per-language glossaries and voices as verified facts', () => {
    const profile = parseBrandProfile({
      contentLanguage: verified('en-US'),
      targetLocales: verified(['he-IL', 'ar-SA']),
      glossaries: verified({
        'he-IL': {
          preferredTerms: [{ term: 'shop', translation: 'חנות' }],
          doNotTranslate: ['Episode'],
          prohibitedPhrases: [],
        },
      }),
      languageVoices: verified({ 'ar-SA': 'Warm and formal' }),
    });
    expect(Object.keys(profile)).toEqual(['contentLanguage', 'targetLocales', 'glossaries', 'languageVoices']);
  });

  it('rejects a glossary keyed by a non-canonical language tag', () => {
    expect(() =>
      parseBrandProfile({
        glossaries: verified({ 'he-il': { preferredTerms: [], doNotTranslate: [], prohibitedPhrases: [] } }),
      }),
    ).toThrow();
  });
});
