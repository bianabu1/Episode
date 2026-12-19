import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { createStoreErrorHandler, sendError, validationMessage as zodMessage } from '../store-http-errors.ts';
import {
  addStudioMember,
  assignCampaignStudio,
  createStudio,
  getTeamOverview,
  removeStudioMember,
} from './team-store.ts';

// HTTP surface for studios, team workload, and campaign studio assignment (EP-0309).
// Identity and authorization come from the session; the SQL functions decide who may do what.

const uuid = z.uuid();
const TEAM_NOT_FOUND = 'Team not found.';
const CAMPAIGN_NOT_FOUND = 'Campaign not found.';

const createStudioBodySchema = z.object({ name: z.string().trim().min(1).max(120) }).strict();
const addMemberBodySchema = z.object({ userId: uuid }).strict();
const assignStudioBodySchema = z
  .object({ studioId: uuid.nullable(), expectedVersion: z.number().int().min(1).max(2147483647) })
  .strict();

const handleTeamError = createStoreErrorHandler({
  notFound: TEAM_NOT_FOUND,
  versionConflict: 'This team changed. Reload and try again.',
  readOnly: 'This team cannot be changed.',
});

const handleCampaignStudioError = createStoreErrorHandler({
  notFound: CAMPAIGN_NOT_FOUND,
  versionConflict: 'This campaign changed. Reload and try again.',
  readOnly: 'Completed campaigns are read-only.',
});

function validationMessage(error: z.ZodError): string {
  return zodMessage(error, 'Team details are invalid.');
}

export function registerTeamRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);
  const routeOptions = { onRequest: requireSession };

  app.get<{ Params: { orgId: string } }>('/organizations/:orgId/team', routeOptions, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', TEAM_NOT_FOUND);
    try {
      return await getTeamOverview(client, { tokenHash: hashToken(request.sessionToken!), orgId: orgId.data });
    } catch (error) {
      return handleTeamError(error, request, reply, { forbiddenAsNotFound: true });
    }
  });

  app.post<{ Params: { orgId: string } }>('/organizations/:orgId/studios', routeOptions, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', TEAM_NOT_FOUND);
    const body = createStudioBodySchema.safeParse(request.body);
    if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
    try {
      const studioId = await createStudio(client, {
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
        name: body.data.name,
      });
      return reply.code(201).send({ studioId });
    } catch (error) {
      return handleTeamError(error, request, reply, { forbiddenAsNotFound: false });
    }
  });

  app.post<{ Params: { orgId: string; studioId: string } }>(
    '/organizations/:orgId/studios/:studioId/members',
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const studioId = uuid.safeParse(request.params.studioId);
      if (!orgId.success || !studioId.success) return sendError(reply, request, 404, 'not_found', TEAM_NOT_FOUND);
      const body = addMemberBodySchema.safeParse(request.body);
      if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        await addStudioMember(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          studioId: studioId.data,
          userId: body.data.userId,
        });
        return reply.code(201).send();
      } catch (error) {
        return handleTeamError(error, request, reply, { forbiddenAsNotFound: false });
      }
    },
  );

  app.delete<{ Params: { orgId: string; studioId: string; userId: string } }>(
    '/organizations/:orgId/studios/:studioId/members/:userId',
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const studioId = uuid.safeParse(request.params.studioId);
      const userId = uuid.safeParse(request.params.userId);
      if (!orgId.success || !studioId.success || !userId.success) {
        return sendError(reply, request, 404, 'not_found', TEAM_NOT_FOUND);
      }
      try {
        await removeStudioMember(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          studioId: studioId.data,
          userId: userId.data,
        });
        return reply.code(204).send();
      } catch (error) {
        return handleTeamError(error, request, reply, { forbiddenAsNotFound: false });
      }
    },
  );

  app.post<{ Params: { orgId: string; campaignId: string } }>(
    '/organizations/:orgId/campaigns/:campaignId/studio',
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const campaignId = uuid.safeParse(request.params.campaignId);
      if (!orgId.success || !campaignId.success) return sendError(reply, request, 404, 'not_found', CAMPAIGN_NOT_FOUND);
      const body = assignStudioBodySchema.safeParse(request.body);
      if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        const version = await assignCampaignStudio(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          campaignId: campaignId.data,
          studioId: body.data.studioId,
          expectedVersion: body.data.expectedVersion,
        });
        return { version };
      } catch (error) {
        return handleCampaignStudioError(error, request, reply, { forbiddenAsNotFound: false });
      }
    },
  );
}
