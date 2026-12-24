import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { sendError } from '../store-http-errors.ts';
import { getPlatformFinance } from './finance-store.ts';

// Platform finance route (EP-0907). It reads the platform session token from the x-platform-session header. The database checks
// that token and the actor's role, and any refusal (42501) is returned as 403. Support and tenant sessions are refused by the database.

const period = z.string().regex(/^\d{4}-\d{2}$/);

export function registerPlatformFinanceRoutes(app: FastifyInstance, client: SqlClient): void {
  app.get<{ Querystring: { period?: string } }>('/ops/finance', async (request: FastifyRequest<{ Querystring: { period?: string } }>, reply: FastifyReply) => {
    const token = request.headers['x-platform-session'];
    if (typeof token !== 'string' || token.length === 0) {
      return sendError(reply, request, 401, 'unauthenticated', 'A platform session is required.');
    }
    const parsed = period.safeParse(request.query.period);
    if (!parsed.success) return sendError(reply, request, 400, 'invalid_period', 'Use a period in the form YYYY-MM.');
    try {
      return await getPlatformFinance(client, { tokenHash: hashToken(token), period: parsed.data });
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === '42501') return sendError(reply, request, 403, 'forbidden', 'Not allowed to read platform finance.');
      throw error;
    }
  });
}
