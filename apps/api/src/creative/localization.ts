// Multilingual adaptation guard (EP-0604a, guide section 17). Localization agents adapt content for a market, and the
// output must pass deterministic checks before it is offered. A language and content-type pair is offered only when
// the EP-0009 benchmark verified it. Direction, glyph coverage and glossary terms are checked in code, not by a model.
// Output that no reviewer has seen is labelled as machine-adapted.

export const RTL_LANGUAGES: ReadonlySet<string> = new Set(['ar', 'fa', 'he', 'ur']);

const RTL_CHARS = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/g;
const LTR_LETTERS = /\p{Script=Latin}/gu;

// Only pairs listed here are offered. The list is filled from benchmark evidence (EP-0009), never by default.
export function isPairOffered(language: string, contentType: string, verifiedPairs: ReadonlySet<string>): boolean {
  return verifiedPairs.has(`${language}:${contentType}`);
}

// Text in an RTL language must have its letters mostly in RTL scripts; an LTR language must not be written
// in RTL script. Digits, punctuation and whitespace are ignored, so they do not decide the direction.
export function checkDirection(language: string, text: string): { ok: boolean; detail: string } {
  const rtl = (text.match(RTL_CHARS) ?? []).length;
  const ltr = (text.match(LTR_LETTERS) ?? []).length;
  const total = rtl + ltr;
  if (total === 0) return { ok: true, detail: 'no letters to check' };
  if (RTL_LANGUAGES.has(language)) {
    return rtl / total >= 0.5 ? { ok: true, detail: 'mostly right-to-left' } : { ok: false, detail: 'right-to-left language written in left-to-right script' };
  }
  return rtl === 0 ? { ok: true, detail: 'left-to-right' } : { ok: false, detail: 'left-to-right language contains right-to-left script' };
}

// Every visible character must be covered by the font. A character outside the coverage ranges is a missing glyph.
export function findMissingGlyphs(text: string, coverage: ReadonlyArray<readonly [number, number]>): string[] {
  const missing = new Set<string>();
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (/\s/u.test(char)) continue;
    if (!coverage.some(([lo, hi]) => code >= lo && code <= hi)) missing.add(char);
  }
  return [...missing];
}

export interface GlossaryEntry {
  sourceTerm: string;
  targetTerm: string;
}

// If a glossary term appears in the source, its approved target must appear in the adapted text.
export function checkGlossary(sourceText: string, adaptedText: string, glossary: readonly GlossaryEntry[]): string[] {
  return glossary
    .filter((entry) => sourceText.includes(entry.sourceTerm) && !adaptedText.includes(entry.targetTerm))
    .map((entry) => `${entry.sourceTerm} must be rendered as ${entry.targetTerm}`);
}

export type ReviewLabel = 'reviewed' | 'machine_adapted_not_reviewed';

export function reviewLabel(hasReviewerForLanguage: boolean): ReviewLabel {
  return hasReviewerForLanguage ? 'reviewed' : 'machine_adapted_not_reviewed';
}

export interface AdaptationCheck {
  offered: boolean;
  label: ReviewLabel;
  problems: string[];
}

// Runs every check. An output is offered only if its pair is verified and it has no problems.
export function checkAdaptation(input: {
  language: string;
  contentType: string;
  sourceText: string;
  adaptedText: string;
  glossary: readonly GlossaryEntry[];
  coverage: ReadonlyArray<readonly [number, number]>;
  verifiedPairs: ReadonlySet<string>;
  hasReviewerForLanguage: boolean;
}): AdaptationCheck {
  const problems: string[] = [];
  if (!isPairOffered(input.language, input.contentType, input.verifiedPairs)) {
    problems.push(`${input.language} for ${input.contentType} is not verified`);
  }
  const direction = checkDirection(input.language, input.adaptedText);
  if (!direction.ok) problems.push(direction.detail);
  const missing = findMissingGlyphs(input.adaptedText, input.coverage);
  if (missing.length > 0) problems.push(`missing glyphs: ${missing.join(' ')}`);
  problems.push(...checkGlossary(input.sourceText, input.adaptedText, input.glossary));
  return {
    offered: problems.length === 0,
    label: reviewLabel(input.hasReviewerForLanguage),
    problems,
  };
}
