export function canonicalJson(value: unknown): string;
export function specHash(spec: unknown): string;
export function routeFromPagePath(relativePath: string): string;
export function parseFrontmatter(text: string): Record<string, string> | null;
export function checkGuide(input: {
  specs: Array<Record<string, unknown>>;
  routes: string[];
  sources: Map<string, string>;
  articles: Map<string, string>;
}): string[];
