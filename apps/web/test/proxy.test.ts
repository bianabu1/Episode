import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { SESSION_COOKIE, proxy } from '../proxy.ts';

function request(path: string, withSession = false): NextRequest {
  const headers: Record<string, string> = withSession ? { cookie: `${SESSION_COOKIE}=token` } : {};
  return new NextRequest(`http://localhost${path}`, { headers });
}

describe('proxy auth guard', () => {
  it.each(['/admin', '/admin/users', '/platform', '/platform/tenants'])(
    'redirects %s to login when no session cookie is present',
    (path) => {
      const response = proxy(request(path));
      const location = new URL(response.headers.get('location') ?? '');
      expect(response.status).toBe(307);
      expect(location.pathname).toBe('/login');
      expect(location.searchParams.get('next')).toBe(path);
    },
  );

  it('lets a guarded path through when a session cookie is present', () => {
    const response = proxy(request('/platform', true));
    expect(response.headers.get('location')).toBeNull();
  });

  it('does not guard public routes', () => {
    const response = proxy(request('/login'));
    expect(response.headers.get('location')).toBeNull();
  });
});
