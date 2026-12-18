import { createHash } from 'node:crypto';
import { z } from 'zod';

// Multilingual content model (EP-0304b). Content language is data on each piece
// of content and is independent of the fixed interface language. Source text is
// stored exactly as received; translations are separate records linked by hash.

// Only canonical BCP-47 tags are accepted, so 'en-us' is rejected in favour of 'en-US'.
// 'und' and private-use tags are not usable content languages.
export function isContentLanguageTag(tag: string): boolean {
  let canonical: string[];
  try {
    canonical = Intl.getCanonicalLocales(tag);
  } catch {
    return false;
  }
  return (
    canonical.length === 1 &&
    canonical[0] === tag &&
    tag !== 'und' &&
    !tag.startsWith('x-') &&
    !tag.includes('-x-')
  );
}

export const contentLanguageSchema = z
  .string()
  .max(35)
  .refine(isContentLanguageTag, 'must be a canonical BCP-47 language tag, such as en-US or he-IL');

export const targetLocalesSchema = z
  .array(contentLanguageSchema)
  .max(12)
  .refine((locales) => new Set(locales).size === locales.length, 'target locales must be unique');

// Fields shared by brands, campaigns, series, episodes and assets. Campaign and
// asset tables add these columns in EP-0305 and EP-0306.
export const contentLanguageFieldsSchema = z
  .object({
    contentLanguage: contentLanguageSchema,
    targetLocales: targetLocalesSchema.default([]),
  })
  .strict();

export const deliverableLanguageSchema = contentLanguageSchema;

const SCRIPT_PATTERNS = [
  { script: 'hebrew', pattern: /\p{Script=Hebrew}/gu, language: 'he' },
  { script: 'arabic', pattern: /\p{Script=Arabic}/gu, language: 'ar' },
  { script: 'greek', pattern: /\p{Script=Greek}/gu, language: 'el' },
  { script: 'hangul', pattern: /\p{Script=Hangul}/gu, language: 'ko' },
  { script: 'kana', pattern: /[\p{Script=Hiragana}\p{Script=Katakana}]/gu, language: 'ja' },
  { script: 'han', pattern: /\p{Script=Han}/gu, language: null },
  { script: 'cyrillic', pattern: /\p{Script=Cyrillic}/gu, language: null },
  { script: 'latin', pattern: /\p{Script=Latin}/gu, language: null },
] as const;

export interface DetectedLanguage {
  script: string | null;
  // Set only when the script identifies one language. Latin, Cyrillic and Han
  // are shared by several languages, so the author must declare them.
  language: string | null;
}

// Script-based detection only. It is a hint for the author, not a verdict.
export function detectLanguage(text: string): DetectedLanguage {
  const counts = SCRIPT_PATTERNS.map((entry) => ({
    ...entry,
    count: text.match(entry.pattern)?.length ?? 0,
  }));
  const kana = counts.find((entry) => entry.script === 'kana');
  const han = counts.find((entry) => entry.script === 'han');
  // Japanese mixes kanji with kana, so any kana outweighs the Han count.
  if (kana && han && kana.count > 0 && han.count > 0) {
    return { script: 'kana', language: 'ja' };
  }
  let winner: (typeof counts)[number] | undefined;
  for (const entry of counts) {
    if (entry.count > 0 && (!winner || entry.count > winner.count)) {
      winner = entry;
    }
  }
  return winner ? { script: winner.script, language: winner.language } : { script: null, language: null };
}

const RTL_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}]/u;
const ANY_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}]|\p{L}/u;

// Direction follows the first strong letter, so each content container can render
// right-to-left or left-to-right text without changing the interface layout.
export function textDirection(text: string): 'rtl' | 'ltr' {
  const first = ANY_LETTER.exec(text);
  return first && RTL_LETTER.test(first[0]) ? 'rtl' : 'ltr';
}

export interface SourceText {
  readonly original: string;
  readonly language: string | null;
  readonly detected: DetectedLanguage;
  readonly sha256: string;
}

export function hashText(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

// Captures a brief, idea, document or comment exactly as written. A declared
// language wins over detection. The result is frozen, and no function here
// replaces `original`.
export function captureSourceText(original: string, declaredLanguage?: string): SourceText {
  if (declaredLanguage !== undefined && !isContentLanguageTag(declaredLanguage)) {
    throw new RangeError(`invalid content language tag: ${declaredLanguage}`);
  }
  const detected = detectLanguage(original);
  return Object.freeze({
    original,
    language: declaredLanguage ?? detected.language,
    detected,
    sha256: hashText(original),
  });
}

export interface WorkingTranslation {
  readonly sourceSha256: string;
  readonly language: string;
  readonly text: string;
  readonly kind: 'machine' | 'human_reviewed';
}

// A translation or adaptation links back to its source by hash, so it can be
// checked against the original text at any time.
export function attachWorkingTranslation(
  source: SourceText,
  translation: { language: string; text: string; kind: WorkingTranslation['kind'] },
): WorkingTranslation {
  if (!isContentLanguageTag(translation.language)) {
    throw new RangeError(`invalid content language tag: ${translation.language}`);
  }
  return Object.freeze({
    sourceSha256: source.sha256,
    language: translation.language,
    text: translation.text,
    kind: translation.kind,
  });
}

export function isSourceIntact(source: SourceText, currentOriginal: string): boolean {
  return hashText(currentOriginal) === source.sha256;
}

// Per-language brand knowledge (Brand Brain). Agents must use these terms.
export const glossarySchema = z
  .object({
    preferredTerms: z
      .array(
        z
          .object({
            term: z.string().min(1).max(120),
            translation: z.string().min(1).max(120).optional(),
          })
          .strict(),
      )
      .max(200),
    doNotTranslate: z.array(z.string().min(1).max(120)).max(200),
    prohibitedPhrases: z.array(z.string().min(1).max(200)).max(200),
  })
  .strict();

export const languageGlossariesSchema = z
  .record(contentLanguageSchema, glossarySchema)
  .refine((glossaries) => Object.keys(glossaries).length <= 20, 'at most 20 language glossaries');

export const languageVoicesSchema = z
  .record(contentLanguageSchema, z.string().min(1).max(2000))
  .refine((voices) => Object.keys(voices).length <= 20, 'at most 20 language voices');
