export type Direction = 'ltr' | 'rtl';

// Locales whose content is set right-to-left.
const RTL_LOCALES = new Set(['ar', 'fa', 'he', 'ur']);

// Hebrew, Arabic, Syriac, Thaana, NKo, Samaritan, Mandaic, Arabic extensions and presentation forms.
const RTL_CHARACTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u;
const LETTER = /\p{L}/u;

// Unicode bidi rule P2: the first strong character decides the paragraph direction.
export function firstStrongDirection(text: string): Direction | null {
  for (const character of text) {
    if (RTL_CHARACTER.test(character)) return 'rtl';
    if (LETTER.test(character)) return 'ltr';
  }
  return null;
}

// A declared content locale wins. Without one, the text decides.
export function contentDirection(locale: string | null, text = ''): Direction {
  const language = locale?.split('-')[0]?.toLowerCase();
  if (language) return RTL_LOCALES.has(language) ? 'rtl' : 'ltr';
  return firstStrongDirection(text) ?? 'ltr';
}
