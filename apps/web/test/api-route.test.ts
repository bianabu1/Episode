import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, PATCH, POST } from '../app/api/[...path]/route.ts';

const ORG = '3f1c2a4e-9b7d-4c6a-8e2f-1a2b3c4d5e6f';
const HOST = 'app.example.com';
const ORIGIN = `https://${HOST}`;
const API = 'http://api.internal:4000';

function request(method: string, path: string, init: { cookie?: string; origin?: string | null; body?: string } = {}) {
  const headers = new Headers({ host: HOST });
  if (init.origin !== null) headers.set('origin', init.origin ?? ORIGIN);
  if (init.cookie) headers.set('cookie', `episode_session=${init.cookie}`);
  return new NextRequest(`${ORIGIN}${path}`, { method, headers, body: init.body });
}

function context(...segments: string[]) {
  return { params: Promise.resolve({ path: segments }) };
}

describe('BFF route handler', () => {
  beforeEach(() => {
    vi.stubEnv('EPISODE_API_URL', API);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('refuses methods outside the allowlist with 405', async () => {
    const res = await GET(request('DELETE', '/api/me', { cookie: 'abc' }), context('me'));
    expect(res.status).toBe(405);
  });

  it('refuses paths outside the allowlist with 404 before any network call', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await GET(request('GET', '/api/auth/logout', { cookie: 'abc' }), context('auth', 'logout'));
    expect(res.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses cross-site mutations with 403 before any network call', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await POST(
      request('POST', `/api/organizations/${ORG}/campaigns`, { cookie: 'abc', origin: 'https://evil.example', body: '{}' }),
      context('organizations', ORG, 'campaigns'),
    );
    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns 401 when the session cookie is missing', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await GET(request('GET', '/api/me'), context('me'));
    expect(res.status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns 503 when the API URL is not configured', async () => {
    vi.stubEnv('EPISODE_API_URL', '');
    const res = await GET(request('GET', '/api/me', { cookie: 'abc' }), context('me'));
    expect(res.status).toBe(503);
  });

  it('forwards only the session cookie and drops upstream set-cookie headers', async () => {
    const fetchSpy = vi.fn(async () =>
      new Response('{"ok":true}', {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-cookie': 'episode_session=stolen; Path=/',
          'x-request-id': 'req-123',
        },
      }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const res = await GET(request('GET', '/api/me?x=1', { cookie: 'session-value' }), context('me'));

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${API}/me?x=1`);
    expect((init.headers as Record<string, string>).cookie).toBe('episode_session=session-value');
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(res.headers.get('x-request-id')).toBe('req-123');
  });

  it('returns 502 when the upstream cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    const res = await GET(request('GET', '/api/me', { cookie: 'abc' }), context('me'));
    expect(res.status).toBe(502);
  });

  it('forwards a PATCH body with a JSON content type', async () => {
    const fetchSpy = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    await PATCH(
      request('PATCH', `/api/organizations/${ORG}/campaigns/${ORG}`, { cookie: 'abc', body: '{"name":"x"}' }),
      context('organizations', ORG, 'campaigns', ORG),
    );
    const init = (fetchSpy.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.body).toBe('{"name":"x"}');
    expect((init.headers as Record<string, string>)['content-type']).toBe('application/json');
  });
});
