import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { createStoreErrorHandler, sendError, validationMessage as zodMessage } from '../store-http-errors.ts';
import { NOTIFICATION_KINDS, getPreferences, listDeliveries, setPreference } from './notification-store.ts';

// HTTP surface for notification preferences and delivery status (EP-0310). The SQL
// functions decide what each session may read or change.

const uuid = z.uuid();
const NOT_FOUND = 'Organization not found.';

const preferenceBodySchema = z
  .object({ kind: z.enum(NOTIFICATION_KINDS), emailEnabled: z.boolean() })
  .strict();
const limitSchema = z.coerce.number().int().min(1).max(50).default(20);

const handleError = createStoreErrorHandler({
  notFound: NOT_FOUND,
  versionConflict: 'Notification settings changed. Reload and try again.',
  readOnly: 'Notification settings cannot be changed.',
});

function validationMessage(error: z.ZodError): string {
  return zodMessage(error, 'Notification settings are invalid.');
}

export function registerNotificationRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);
  const routeOptions = { onRequest: requireSession };

  app.get<{ Params: { orgId: string } }>(
    '/organizations/:orgId/notification-preferences',
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', NOT_FOUND);
      try {
        const preferences = await getPreferences(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
        });
        return { preferences };
      } catch (error) {
        return handleError(error, request, reply, { forbiddenAsNotFound: true });
      }
    },
  );

  app.put<{ Params: { orgId: string } }>(
    '/organizations/:orgId/notification-preferences',
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', NOT_FOUND);
      const body = preferenceBodySchema.safeParse(request.body);
      if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        await setPreference(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          kind: body.data.kind,
          emailEnabled: body.data.emailEnabled,
        });
        return reply.code(204).send();
      } catch (error) {
        return handleError(error, request, reply, { forbiddenAsNotFound: true });
      }
    },
  );

  app.get<{ Params: { orgId: string }; Querystring: { limit?: string } }>(
    '/organizations/:orgId/notification-deliveries',
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', NOT_FOUND);
      const limit = limitSchema.safeParse(request.query.limit);
      if (!limit.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(limit.error));
      try {
        const deliveries = await listDeliveries(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          limit: limit.data,
        });
        return { deliveries };
      } catch (error) {
        return handleError(error, request, reply, { forbiddenAsNotFound: true });
      }
    },
  );
}
