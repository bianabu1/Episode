import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { loadConfig } from '@episode/config';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer } from '../../src/server.ts';

// Black-box QA for docs/api/identity.md. Tests talk to a real HTTP listener with fetch.
// The database is a fresh in-process PGlite per test file.

const PASSWORD = 'correct horse battery staple';
const COOKIE_NAME = 'episode_session';

let pg: PGlite;
let app: FastifyInstance;
let baseUrl: string;

interface Result {
  status: number;
  body: any;
  setCookie: string | undefined;
}

async function call(
  path: string,
  options: { method?: string; body?: unknown; cookie?: string } = {},
): Promise<Result> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (options.cookie) {
    headers.cookie = `${COOKIE_NAME}=${options.cookie}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let body: any = undefined;
  if (text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  const setCookie = res.headers.getSetCookie().find((c) => c.startsWith(`${COOKIE_NAME}=`));
  return { status: res.status, body, setCookie };
}

function cookieValue(setCookie: string): string {
  return (setCookie.split(';')[0] ?? '').slice(`${COOKIE_NAME}=`.length);
}

function uniqueEmail(): string {
  return `qa-${randomUUID()}@example.com`;
}

function uniqueSlug(): string {
  return `qa-${randomUUID().slice(0, 8)}`;
}

async function registerUser(email = uniqueEmail(), password = PASSWORD) {
  const res = await call('/auth/register', { method: 'POST', body: { email, password } });
  if (res.status !== 202) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  const login = await call('/auth/login', { method: 'POST', body: { email, password } });
  if (login.status !== 200) throw new Error(`login after register failed: ${login.status}`);
  return { email, password, userId: login.body.userId as string };
}

async function loginUser(email: string, password = PASSWORD): Promise<string> {
  const res = await call('/auth/login', { method: 'POST', body: { email, password } });
  if (res.status !== 200 || !res.setCookie) {
    throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return cookieValue(res.setCookie);
}

async function createOrg(cookie: string, slug: string, name = 'QA Org') {
  const res = await call('/organizations', { method: 'POST', cookie, body: { slug, name } });
  if (res.status !== 201) throw new Error(`create org failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.id as string;
}

beforeAll(async () => {
  pg = new PGlite();
  await migrate(pg);
  app = buildServer({
    config: loadConfig({ NODE_ENV: 'test' }),
    db: pg as any,
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
}, 60_000);

afterAll(async () => {
  await app?.close();
  await pg?.close();
});

describe('POST /auth/register', () => {
  it('returns 202 with the same body for a new and an existing email', async () => {
    const email = uniqueEmail();
    const first = await call('/auth/register', { method: 'POST', body: { email, password: PASSWORD } });
    const second = await call('/auth/register', { method: 'POST', body: { email, password: PASSWORD } });
    expect(first.status).toBe(202);
    expect(second.status).toBe(202);
    expect(first.body).toEqual(second.body);
    expect(first.body.userId).toBeUndefined();
  });

  it('rejects unknown fields such as role with 400', async () => {
    const res = await call('/auth/register', {
      method: 'POST',
      body: { email: uniqueEmail(), password: PASSWORD, role: 'organization_owner' },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBeTypeOf('string');
  });

  it('rejects an invalid email with 400', async () => {
    const res = await call('/auth/register', {
      method: 'POST',
      body: { email: 'not-an-email', password: PASSWORD },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBeTypeOf('string');
  });
});

describe('POST /auth/login', () => {
  it('returns 200 with a session cookie that is HttpOnly, SameSite=Strict, and Path=/', async () => {
    const user = await registerUser();
    const res = await call('/auth/login', {
      method: 'POST',
      body: { email: user.email, password: user.password },
    });
    expect(res.status).toBe(200);
    expect(res.body.userId).toBe(user.userId);
    expect(res.setCookie).toBeDefined();
    const attrs = res.setCookie!.split(';').map((a) => a.trim().toLowerCase());
    expect(attrs).toContain('httponly');
    expect(attrs).toContain('samesite=strict');
    expect(attrs).toContain('path=/');
    expect(attrs.some((a) => a.startsWith('max-age='))).toBe(true);
  });

  it('returns the same status, code, and message for unknown email and wrong password', async () => {
    const user = await registerUser();
    const unknown = await call('/auth/login', {
      method: 'POST',
      body: { email: uniqueEmail(), password: PASSWORD },
    });
    const wrong = await call('/auth/login', {
      method: 'POST',
      body: { email: user.email, password: 'definitely the wrong password' },
    });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.error.code).toBe('invalid_credentials');
    expect(wrong.body.error.code).toBe('invalid_credentials');
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
    expect(unknown.setCookie).toBeUndefined();
    expect(wrong.setCookie).toBeUndefined();
  });
});

describe('unauthenticated access', () => {
  it('returns 401 for GET /me without a cookie', async () => {
    const res = await call('/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBeTypeOf('string');
  });

  it('returns 401 for GET /organizations without a cookie', async () => {
    const res = await call('/organizations');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBeTypeOf('string');
  });

  it('returns 401 for a forged cookie value', async () => {
    const user = await registerUser();
    const valid = await loginUser(user.email);
    const tampered = valid.slice(0, -1) + (valid.endsWith('a') ? 'b' : 'a');
    for (const value of [tampered, 'forged-session-value', randomUUID()]) {
      expect((await call('/me', { cookie: value })).status).toBe(401);
      expect((await call('/organizations', { cookie: value })).status).toBe(401);
    }
  });

  it('returns 401 for an expired session cookie', async () => {
    const user = await registerUser();
    const cookie = await loginUser(user.email);
    expect((await call('/me', { cookie })).status).toBe(200);

    // Force the user's sessions past their expiry in the test database.
    await pg.query(
      "update sessions set expires_at = now() - interval '1 minute' where user_id = $1",
      [user.userId],
    );

    expect((await call('/me', { cookie })).status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  it('returns 204 and the old cookie then returns 401 on GET /me', async () => {
    const user = await registerUser();
    const cookie = await loginUser(user.email);
    expect((await call('/me', { cookie })).status).toBe(200);

    const logout = await call('/auth/logout', { method: 'POST', cookie });
    expect(logout.status).toBe(204);

    expect((await call('/me', { cookie })).status).toBe(401);
  });
});

describe('organizations', () => {
  it('creates an organization with 201 and lists it with role organization_owner', async () => {
    const user = await registerUser();
    const cookie = await loginUser(user.email);
    const slug = uniqueSlug();
    const create = await call('/organizations', {
      method: 'POST',
      cookie,
      body: { slug, name: 'QA Owned Org' },
    });
    expect(create.status).toBe(201);
    expect(typeof create.body.id).toBe('string');

    const list = await call('/organizations', { cookie });
    expect(list.status).toBe(200);
    const match = list.body.organizations.find((o: any) => o.id === create.body.id);
    expect(match).toBeDefined();
    expect(match.slug).toBe(slug);
    expect(match.name).toBe('QA Owned Org');
    expect(match.role).toBe('organization_owner');
  });

  it('returns 404 not_found identical for another user org, a missing org, and a malformed id', async () => {
    const owner = await registerUser();
    const orgId = await createOrg(await loginUser(owner.email), uniqueSlug());

    const intruderCookie = await loginUser((await registerUser()).email);

    const foreign = await call(`/organizations/${orgId}`, { cookie: intruderCookie });
    const missing = await call(`/organizations/${randomUUID()}`, { cookie: intruderCookie });
    const malformed = await call('/organizations/not-a-uuid', { cookie: intruderCookie });

    for (const res of [foreign, missing, malformed]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('not_found');
    }
    expect(foreign.body.error.message).toBe(missing.body.error.message);
    expect(foreign.body.error.message).toBe(malformed.body.error.message);
  });

  it('lets the owner read their own organization with role organization_owner', async () => {
    const owner = await registerUser();
    const cookie = await loginUser(owner.email);
    const orgId = await createOrg(cookie, uniqueSlug());
    const res = await call(`/organizations/${orgId}`, { cookie });
    expect(res.status).toBe(200);
    expect(res.body.organizationId).toBe(orgId);
    expect(res.body.role).toBe('organization_owner');
  });

  it('rejects a role field in POST /organizations with 400 (mass assignment)', async () => {
    const user = await registerUser();
    const cookie = await loginUser(user.email);
    const res = await call('/organizations', {
      method: 'POST',
      cookie,
      body: { slug: uniqueSlug(), name: 'Escalation Attempt', role: 'organization_owner' },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBeTypeOf('string');
  });

  it.each([
    ['too short', 'ab'],
    ['uppercase', 'QA-Uppercase'],
    ['leading hyphen', '-leading-hyphen'],
  ])('rejects a slug that is %s with 400', async (_label, slug) => {
    const user = await registerUser();
    const cookie = await loginUser(user.email);
    const res = await call('/organizations', {
      method: 'POST',
      cookie,
      body: { slug, name: 'Bad Slug Org' },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBeTypeOf('string');
  });
});
