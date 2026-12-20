// Backend-for-frontend allowlist (EP-0306 UI). Only these API paths are reachable from the
// browser through /api/*; anything else is refused before a network call is made.
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

const ALLOWED_PATHS: readonly RegExp[] = [
  /^\/me$/,
  /^\/organizations$/,
  new RegExp(`^/organizations/${UUID}/accounts$`),
  new RegExp(`^/organizations/${UUID}/campaigns$`),
  new RegExp(`^/organizations/${UUID}/campaigns/${UUID}$`),
  new RegExp(`^/organizations/${UUID}/campaigns/${UUID}/transitions$`),
  new RegExp(`^/organizations/${UUID}/overview$`),
  new RegExp(`^/organizations/${UUID}/settings$`),
  new RegExp(`^/organizations/${UUID}/data-requests$`),
  new RegExp(`^/organizations/${UUID}/members/${UUID}/sessions/revoke$`),
  /^\/asset-types$/,
  new RegExp(`^/organizations/${UUID}/assets$`),
  new RegExp(`^/organizations/${UUID}/assets/duplicates$`),
  new RegExp(`^/organizations/${UUID}/assets/${UUID}/versions$`),
  new RegExp(`^/organizations/${UUID}/assets/${UUID}/archive$`),
];

export const PROXY_METHODS = ['GET', 'POST', 'PUT', 'PATCH'] as const;
export type ProxyMethod = (typeof PROXY_METHODS)[number];

export function isAllowedApiPath(path: string): boolean {
  return ALLOWED_PATHS.some((pattern) => pattern.test(path));
}

export function isAllowedMethod(method: string): method is ProxyMethod {
  return (PROXY_METHODS as readonly string[]).includes(method);
}

// State-changing requests must come from this site: the Origin must match this request's scheme
// and host, and a browser-reported Sec-Fetch-Site other than same-origin is refused. A missing
// Origin is refused too, which blocks cross-site form posts even if the cookie were sent cross-site.
export interface MutationSource {
  method: string;
  origin: string | null;
  host: string | null;
  protocol: string;
  fetchSite: string | null;
}

export function isSameOriginMutation({ method, origin, host, protocol, fetchSite }: MutationSource): boolean {
  if (method === 'GET') return true;
  if (!origin || !host) return false;
  if (fetchSite !== null && fetchSite !== 'same-origin') return false;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === `${protocol}:` && parsed.host === host;
  } catch {
    return false;
  }
}
