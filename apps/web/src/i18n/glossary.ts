// Central interface wording. The interface language is fixed to English (blueprint Part 25.9).
// Templates use named placeholders like {name}; every value is passed whole, never concatenated,
// so word order can change per language without touching code.
export const GLOSSARY = {
  'surface.customer.title': 'Customer workspace',
  'surface.studio-admin.title': 'Studio administration',
  'surface.client.title': 'Client workspace',
  'surface.platform-admin.title': 'Platform administration',
  'nav.overview': 'Overview',
  'nav.settings': 'Settings',
  'crumb.home': 'Home',
  'discard.unsaved': 'You have unsaved changes. Switching organization will discard them. Continue?',
  'list.summary': '{count} items',
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;

export type GlossaryParams = Readonly<Record<string, string | number>>;

const PLACEHOLDER = /\{(\w+)\}/g;

export function t(key: GlossaryKey, params: GlossaryParams = {}): string {
  return GLOSSARY[key].replace(PLACEHOLDER, (_match, name: string) => {
    if (!(name in params)) {
      throw new Error(`Missing glossary parameter "${name}" for "${key}"`);
    }
    return String(params[name]);
  });
}
