import type { preHandlerAsyncHookHandler } from 'fastify';
import { resolveSession } from '@episode/auth';
import type { SqlClient } from '@episode/db';

export const SESSION_COOKIE = 'episode_session';

declare module 'fastify' {
  interface FastifyRequest {
    userId?: string;
    sessionToken?: string;
  }
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() === name) {
      const value = part.slice(separator + 1).trim();
      return value || undefined;
    }
  }
  return undefined;
}

// The web proxy only checks that a session cookie exists. This guard is the
// real check: it resolves the token against the database on every request.
export function createSessionGuard(client: SqlClient): preHandlerAsyncHookHandler {
  return async (request, reply) => {
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    const userId = token ? await resolveSession(client, token) : null;
    if (!token || !userId) {
      return reply.code(401).send({
        error: { code: 'unauthenticated', message: 'Sign in required.', requestId: request.id },
      });
    }
    request.userId = userId;
    request.sessionToken = token;
  };
}
