import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { createStoreErrorHandler, sendError, validationMessage as zodMessage } from '../store-http-errors.ts';
import {
  createDataRequest,
  DATA_REQUEST_KINDS,
  getOrganizationSettings,
  listDataRequests,
  revokeMemberSessions,
  setOrganizationSettings,
  settingsUpdateSchema,
} from './settings-store.ts';

// HTTP surface for organization settings, member session revocation, and data request records
// (EP-0312). Identity and authorization come from the session; the SQL functions decide who may do what.

const uuid = z.uuid();
const SETTINGS_NOT_FOUND = 'Settings not found.';
const MEMBER_NOT_FOUND = 'Member not found.';
const DATA_REQUESTS_NOT_FOUND = 'Data requests not found.';

const createDataRequestBodySchema = z.object({ kind: z.enum(DATA_REQUEST_KINDS) }).strict();

const handleSettingsError = createStoreErrorHandler({
  notFound: SETTINGS_NOT_FOUND,
  versionConflict: 'Settings changed. Reload and try again.',
  readOnly: 'Settings cannot be changed.',
});

const handleMemberError = createStoreErrorHandler({
  notFound: MEMBER_NOT_FOUND,
  versionConflict: 'Member changed. Reload and try again.',
  readOnly: 'Sessions cannot be revoked.',
});

const handleDataRequestError = createStoreErrorHandler({
  notFound: DATA_REQUESTS_NOT_FOUND,
  versionConflict: 'Data requests changed. Reload and try again.',
  readOnly: 'Data requests cannot be changed.',
});

function validationMessage(error: z.ZodError): string {
  return zodMessage(error, 'Settings details are invalid.');
}

export function registerSettingsRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);
  const routeOptions = { onRequest: requireSession };

  app.get<{ Params: { orgId: string } }>('/organizations/:orgId/settings', routeOptions, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', SETTINGS_NOT_FOUND);
    try {
      return await getOrganizationSettings(client, { tokenHash: hashToken(request.sessionToken!), orgId: orgId.data });
    } catch (error) {
      return handleSettingsError(error, request, reply, { forbiddenAsNotFound: true });
    }
  });

  app.put<{ Params: { orgId: string } }>('/organizations/:orgId/settings', routeOptions, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', SETTINGS_NOT_FOUND);
    const body = settingsUpdateSchema.safeParse(request.body);
    if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
    try {
      await setOrganizationSettings(client, {
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
        ...body.data,
      });
      return reply.code(204).send();
    } catch (error) {
      return handleSettingsError(error, request, reply, { forbiddenAsNotFound: false });
    }
  });

  app.post<{ Params: { orgId: string; userId: string } }>(
    '/organizations/:orgId/members/:userId/sessions/revoke',
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const userId = uuid.safeParse(request.params.userId);
      if (!orgId.success || !userId.success) return sendError(reply, request, 404, 'not_found', MEMBER_NOT_FOUND);
      try {
        const revoked = await revokeMemberSessions(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          userId: userId.data,
        });
        return { revoked };
      } catch (error) {
        return handleMemberError(error, request, reply, { forbiddenAsNotFound: false });
      }
    },
  );

  app.get<{ Params: { orgId: string } }>('/organizations/:orgId/data-requests', routeOptions, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', DATA_REQUESTS_NOT_FOUND);
    try {
      return { requests: await listDataRequests(client, { tokenHash: hashToken(request.sessionToken!), orgId: orgId.data }) };
    } catch (error) {
      return handleDataRequestError(error, request, reply, { forbiddenAsNotFound: true });
    }
  });

  app.post<{ Params: { orgId: string } }>('/organizations/:orgId/data-requests', routeOptions, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', DATA_REQUESTS_NOT_FOUND);
    const body = createDataRequestBodySchema.safeParse(request.body);
    if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
    try {
      const requestId = await createDataRequest(client, {
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
        kind: body.data.kind,
      });
      return reply.code(201).send({ requestId });
    } catch (error) {
      return handleDataRequestError(error, request, reply, { forbiddenAsNotFound: false });
    }
  });
}
