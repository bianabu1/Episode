import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { getWorkspace } from './workspace-store.ts';

// Lets the web app choose which surfaces to show. Non-members get the same 404 as a
// missing organization, so IDs cannot be probed.

const uuid = z.uuid();

export function registerWorkspaceRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);

  app.get<{ Params: { orgId: string } }>(
    '/organizations/:orgId/workspace',
    { preHandler: requireSession },
    async (request: FastifyRequest<{ Params: { orgId: string } }>, reply: FastifyReply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) {
        return reply.code(404).send({ error: { code: 'not_found', message: 'Organization not found.', requestId: request.id } });
      }
      try {
        const workspace = await getWorkspace(client, { tokenHash: hashToken(request.sessionToken!), orgId: orgId.data });
        return { workspace };
      } catch (error) {
        if ((error as { code?: unknown } | null)?.code === '42501') {
          return reply.code(404).send({ error: { code: 'not_found', message: 'Organization not found.', requestId: request.id } });
        }
        throw error;
      }
    },
  );
}
