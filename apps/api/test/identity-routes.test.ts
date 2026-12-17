import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildServer } from '../src/server.ts';
import { loginRateKey } from '../src/identity-routes.ts';

const PASSWORD = 'correct horse battery staple';

function cookieFrom(setCookie: string | string[] | undefined): string {
  const header = Array.isArray(setCookie) ? setCookie[0]! : setCookie!;
  return header.split(';')[0]!;
}

describe('loginRateKey', () => {
  it('keys IPv4 and IPv4-mapped addresses unchanged', () => {
    expect(loginRateKey('203.0.113.7')).toBe('203.0.113.7');
    expect(loginRateKey('::ffff:203.0.113.7')).toBe('::ffff:203.0.113.7');
  });

  it('uses the /64 prefix even when :: falls inside it', () => {
    // Host bits must not change the key, or one /64 gets many buckets.
    expect(loginRateKey('2001:db8::a:b:c:d')).toBe('2001:0db8:0000:0000');
    expect(loginRateKey('2001:DB8:0:0:ffff::1')).toBe('2001:0db8:0000:0000');
    expect(loginRateKey('2001:db8:0:1::5')).toBe('2001:0db8:0000:0001');
  });
});

describe('identity routes', () => {
  let db: PGlite;
  let app: FastifyInstance;

  const register = (email: string) =>
    app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: PASSWORD } });

  const signIn = async (email: string): Promise<string> => {
    const response = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: PASSWORD } });
    expect(response.statusCode).toBe(200);
    return cookieFrom(response.headers['set-cookie']);
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }), db });
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('issues an HttpOnly, SameSite=Strict session cookie on login', async () => {
    await register('owner@example.com');
    const response = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'owner@example.com', password: PASSWORD },
    });
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toContain('episode_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
  });

  it('returns the same error for an unknown email and a wrong password', async () => {
    await register('known@example.com');
    const unknown = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'nobody@example.com', password: PASSWORD },
    });
    const wrong = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'known@example.com', password: 'wrong password value' },
    });
    expect(unknown.statusCode).toBe(401);
    expect(wrong.statusCode).toBe(401);
    expect(unknown.json().error.code).toBe(wrong.json().error.code);
    expect(unknown.json().error.message).toBe(wrong.json().error.message);
  });

  it('returns 400 for a password that fails the policy instead of a 500', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'short@example.com', password: 'short' },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('validation_failed');
  });

  it('limits login attempts from one IP across accounts with 429', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 65; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email: `spray${i}@example.com`, password: 'wrong password value' },
      });
      statuses.push(res.statusCode);
    }
    expect(statuses).toContain(429);
    expect(statuses[0]).toBe(401);
  }, 60_000);

  it('does not let concurrent bursts from one IP exceed the failure budget', async () => {
    const responses = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        app.inject({
          method: 'POST',
          url: '/auth/login',
          payload: { email: `burst${i}@example.com`, password: 'wrong password value' },
        }),
      ),
    );
    const unauthorized = responses.filter((r) => r.statusCode === 401).length;
    expect(unauthorized).toBeLessThanOrEqual(20);
    expect(responses.some((r) => r.statusCode === 429)).toBe(true);
  }, 60_000);

  it('rejects a protected route without a session', async () => {
    const response = await app.inject({ method: 'GET', url: '/me' });
    expect(response.statusCode).toBe(401);
  });

  it('invalidates the session on logout', async () => {
    await register('logout@example.com');
    const cookie = await signIn('logout@example.com');
    await app.inject({ method: 'POST', url: '/auth/logout', headers: { cookie } });
    const response = await app.inject({ method: 'GET', url: '/me', headers: { cookie } });
    expect(response.statusCode).toBe(401);
  });

  it('rejects unknown fields on registration so clients cannot set privileged attributes', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'mass@example.com', password: PASSWORD, role: 'platform_admin' },
    });
    expect(response.statusCode).toBe(400);
  });

  it('creates an organization for the signed-in user and lists it back', async () => {
    await register('creator@example.com');
    const cookie = await signIn('creator@example.com');
    const created = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: { cookie },
      payload: { slug: 'acme-studio', name: 'Acme Studio' },
    });
    expect(created.statusCode).toBe(201);
    const listed = await app.inject({ method: 'GET', url: '/organizations', headers: { cookie } });
    expect(listed.json().organizations).toEqual([
      expect.objectContaining({ id: created.json().id, slug: 'acme-studio', role: 'organization_owner' }),
    ]);
  });

  it('returns 404 for an organization the caller does not belong to, same as a missing one', async () => {
    await register('owner-a@example.com');
    await register('outsider@example.com');
    const ownerCookie = await signIn('owner-a@example.com');
    const outsiderCookie = await signIn('outsider@example.com');
    const created = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: { cookie: ownerCookie },
      payload: { slug: 'private-org', name: 'Private' },
    });
    const orgId = created.json().id as string;

    const foreign = await app.inject({ method: 'GET', url: `/organizations/${orgId}`, headers: { cookie: outsiderCookie } });
    const missing = await app.inject({
      method: 'GET',
      url: '/organizations/00000000-0000-4000-8000-000000000000',
      headers: { cookie: outsiderCookie },
    });
    const malformed = await app.inject({ method: 'GET', url: '/organizations/not-a-uuid', headers: { cookie: outsiderCookie } });

    expect(foreign.statusCode).toBe(404);
    expect(foreign.json().error.code).toBe(missing.json().error.code);
    expect(foreign.json().error.message).toBe(missing.json().error.message);
    expect(malformed.statusCode).toBe(404);
  });

  it('ignores a client-supplied role when creating an organization', async () => {
    await register('escalate@example.com');
    const cookie = await signIn('escalate@example.com');
    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: { cookie },
      payload: { slug: 'escalate-org', name: 'Escalate', role: 'platform_admin' },
    });
    expect(response.statusCode).toBe(400);
  });
});
