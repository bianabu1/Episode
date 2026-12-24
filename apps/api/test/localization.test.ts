import { describe, expect, it } from 'vitest';
import { checkAdaptation, checkDirection, findMissingGlyphs, isPairOffered } from '../src/creative/localization.ts';

// EP-0604a: only benchmarked pairs are offered; seeded wrong-direction text, missing glyphs and glossary violations are caught.

const coverage: Array<readonly [number, number]> = [
  [0x20, 0x7e], // basic Latin
  [0xa0, 0xff], // Latin-1
  [0x0590, 0x05ff], // Hebrew
];
const verified = new Set(['he:short_form_video']);
const base = {
  language: 'he',
  contentType: 'short_form_video',
  sourceText: 'Try the new spring collection today',
  adaptedText: 'נסו את הקולקציה החדשה של האביב היום',
  glossary: [],
  coverage,
  verifiedPairs: verified,
  hasReviewerForLanguage: false,
};

describe('multilingual adaptation guard (EP-0604a)', () => {
  it('offers only language and content-type pairs the benchmark verified', () => {
    expect(isPairOffered('he', 'short_form_video', verified)).toBe(true);
    expect(isPairOffered('ar', 'short_form_video', verified)).toBe(false);
    expect(checkAdaptation({ ...base, language: 'ar' }).offered).toBe(false);
  });

  it('labels machine-adapted output as not reviewed when no reviewer exists, and offers it otherwise', () => {
    expect(checkAdaptation(base)).toEqual({ offered: true, label: 'machine_adapted_not_reviewed', problems: [] });
    expect(checkAdaptation({ ...base, hasReviewerForLanguage: true }).label).toBe('reviewed');
  });

  it('catches Hebrew written in Latin letters, and Hebrew inside an English output', () => {
    expect(checkDirection('he', 'Nisu et hakolekziya').ok).toBe(false);
    expect(checkAdaptation({ ...base, adaptedText: 'Try the new spring collection today' }).offered).toBe(false);
    expect(checkDirection('en', 'Hello שלום').ok).toBe(false);
    expect(checkDirection('en', 'Hello world 2026!').ok).toBe(true);
  });

  it('catches characters the font cannot draw', () => {
    expect(findMissingGlyphs('hello 😀', coverage)).toEqual(['😀']);
    const problems = checkAdaptation({ ...base, adaptedText: 'נסו את הקולקציה 😀' }).problems;
    expect(problems).toContain('missing glyphs: 😀');
  });

  it('catches a glossary term that was not rendered with its approved target', () => {
    const glossary = [{ sourceTerm: 'spring collection', targetTerm: 'קולקציית האביב' }];
    const result = checkAdaptation({ ...base, glossary });
    expect(result.offered).toBe(false);
    expect(result.problems).toEqual(['spring collection must be rendered as קולקציית האביב']);

    const compliant = checkAdaptation({ ...base, glossary, adaptedText: 'נסו את קולקציית האביב היום' });
    expect(compliant.offered).toBe(true);
  });
});
