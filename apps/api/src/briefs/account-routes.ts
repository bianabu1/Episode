import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { getWorkspace } from '../workspace/workspace-store.ts';
import { listClientAccounts } from './briefs-store.ts';

// Read-only list of client accounts for the agency picker (EP-0305 follow-up).
// Non-agency members get 404 so organization IDs cannot be probed (same policy as campaign reads).
// Direct brand workspaces have no client accounts, so they also get 404 (ADR 0039).

const uuid = z.uuid();

export function registerAccountRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);

  app.get<{ Params: { orgId: string } }>(
    '/organizations/:orgId/accounts',
    { preHandler: requireSession },
    async (request: FastifyRequest<{ Params: { orgId: string } }>, reply: FastifyReply) => {
      const notFound = () =>
        reply.code(404).send({ error: { code: 'not_found', message: 'Organization not found.', requestId: request.id } });
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) {
        return notFound();
      }
      try {
        const tokenHash = hashToken(request.sessionToken!);
        const workspace = await getWorkspace(client, { tokenHash, orgId: orgId.data });
        if (workspace.kind !== 'agency') {
          return notFound();
        }
        const accounts = await listClientAccounts(client, { tokenHash, orgId: orgId.data });
        return { accounts };
      } catch (error) {
        if ((error as { code?: unknown } | null)?.code === '42501') {
          return notFound();
        }
        throw error;
      }
    },
  );
}
