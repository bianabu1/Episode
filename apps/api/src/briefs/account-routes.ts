import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { listClientAccounts } from './briefs-store.ts';

// Read-only list of client accounts for the agency picker (EP-0305 follow-up).
// Non-agency members get 404 so organization IDs cannot be probed (same policy as campaign reads).

const uuid = z.uuid();

export function registerAccountRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);

  app.get<{ Params: { orgId: string } }>(
    '/organizations/:orgId/accounts',
    { preHandler: requireSession },
    async (request: FastifyRequest<{ Params: { orgId: string } }>, reply: FastifyReply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) {
        return reply.code(404).send({ error: { code: 'not_found', message: 'Organization not found.', requestId: request.id } });
      }
      try {
        const accounts = await listClientAccounts(client, { tokenHash: hashToken(request.sessionToken!), orgId: orgId.data });
        return { accounts };
      } catch (error) {
        if ((error as { code?: unknown } | null)?.code === '42501') {
          return reply.code(404).send({ error: { code: 'not_found', message: 'Organization not found.', requestId: request.id } });
        }
        throw error;
      }
    },
  );
}
