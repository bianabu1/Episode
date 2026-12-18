// Backend-for-frontend allowlist (EP-0306 UI). Only these API paths are reachable from the
// browser through /api/*; anything else is refused before a network call is made.
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

const ALLOWED_PATHS: readonly RegExp[] = [
  /^\/me$/,
  /^\/organizations$/,
  new RegExp(`^/organizations/${UUID}/campaigns$`),
  new RegExp(`^/organizations/${UUID}/campaigns/${UUID}$`),
  new RegExp(`^/organizations/${UUID}/campaigns/${UUID}/transitions$`),
];

export const PROXY_METHODS = ['GET', 'POST', 'PATCH'] as const;
export type ProxyMethod = (typeof PROXY_METHODS)[number];

export function isAllowedApiPath(path: string): boolean {
  return ALLOWED_PATHS.some((pattern) => pattern.test(path));
}

export function isAllowedMethod(method: string): method is ProxyMethod {
  return (PROXY_METHODS as readonly string[]).includes(method);
}
