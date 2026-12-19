import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { createStoreErrorHandler, sendError } from '../store-http-errors.ts';
import { getExecutiveOverview } from './overview-store.ts';

// HTTP surface for the executive overview (EP-0311). The overview is hidden (404) from anyone
// who is not an agency member, so client viewers do not learn that it exists (ADR 0037).

const uuid = z.uuid();
const OVERVIEW_NOT_FOUND = 'Overview not found.';

const handleOverviewError = createStoreErrorHandler({
  notFound: OVERVIEW_NOT_FOUND,
  versionConflict: 'The overview changed. Reload and try again.',
  readOnly: 'The overview is read-only.',
});

export function registerOverviewRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);

  app.get<{ Params: { orgId: string } }>(
    '/organizations/:orgId/overview',
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', OVERVIEW_NOT_FOUND);
      try {
        return await getExecutiveOverview(client, { tokenHash: hashToken(request.sessionToken!), orgId: orgId.data });
      } catch (error) {
        return handleOverviewError(error, request, reply, { forbiddenAsNotFound: true });
      }
    },
  );
}
