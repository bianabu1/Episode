import { PGlite } from '@electric-sql/pglite';
import { createSession, registerUser, revokeSession } from '@episode/auth';
import { migrate } from '@episode/db';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SESSION_COOKIE, createSessionGuard, readCookie } from '../src/session-guard.ts';

const PASSWORD = 'correct horse battery staple';

describe('readCookie', () => {
  it('finds the named cookie among several', () => {
    expect(readCookie(`a=1; ${SESSION_COOKIE}=tok=with=equals; b=2`, SESSION_COOKIE)).toBe('tok=with=equals');
  });

  it('returns undefined for a missing or empty cookie', () => {
    expect(readCookie(undefined, SESSION_COOKIE)).toBeUndefined();
    expect(readCookie(`${SESSION_COOKIE}=`, SESSION_COOKIE)).toBeUndefined();
  });
});

describe('session guard', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let token: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    const userId = await registerUser(db, 'guard@example.com', PASSWORD);
    token = await createSession(db, userId, 12);
    app = Fastify();
    app.get('/protected', { preHandler: createSessionGuard(db) }, async (request) => ({ userId: request.userId }));
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('rejects a request with no session cookie', async () => {
    const response = await app.inject({ method: 'GET', url: '/protected' });
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe('unauthenticated');
  });

  it('rejects a forged cookie that is not a stored session', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { cookie: `${SESSION_COOKIE}=forged-token` },
    });
    expect(response.statusCode).toBe(401);
  });

  it('rejects a session that has been revoked on the server', async () => {
    await revokeSession(db, token);
    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    });
    expect(response.statusCode).toBe(401);
  });

  it('attaches the user id for a valid session', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().userId).toMatch(/^[0-9a-f-]{36}$/);
  });
});
