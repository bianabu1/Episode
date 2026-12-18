import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { createStoreErrorHandler, sendError, validationMessage as zodMessage } from '../store-http-errors.ts';
import {
  campaignCreateBodySchema,
  campaignListFilterSchema,
  campaignStatusSchema,
  campaignUpdateBodySchema,
} from './campaign-schema.ts';
import { createCampaign, getCampaign, listCampaigns, transitionCampaign, updateCampaign } from './campaigns-store.ts';

// HTTP surface for campaigns (EP-0306). Authorization and lifecycle rules live in SQL;
// these routes map its SQLSTATE signals to HTTP status codes.

const uuid = z.uuid();
const transitionBodySchema = z.object({ expectedVersion: z.number().int().min(1), to: campaignStatusSchema }).strict();

type Params = { orgId: string; campaignId?: string };

const handleStoreError = createStoreErrorHandler({
  notFound: 'Campaign not found.',
  versionConflict: 'This campaign was changed by someone else. Reload and try again.',
  readOnly: 'Completed campaigns are read-only.',
});

function validationMessage(error: z.ZodError): string {
  return zodMessage(error, 'Campaign details are invalid.');
}

export function registerCampaignRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);
  const base = '/organizations/:orgId/campaigns';

  app.get<{ Params: Params; Querystring: Record<string, unknown> }>(
    base,
    { preHandler: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
      const filter = campaignListFilterSchema.safeParse(request.query);
      if (!filter.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(filter.error));
      try {
        const campaigns = await listCampaigns(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          ...filter.data,
        });
        return { campaigns };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
      }
    },
  );

  app.post<{ Params: Params }>(base, { preHandler: requireSession }, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
    const body = campaignCreateBodySchema.safeParse(request.body);
    if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
    try {
      const campaignId = await createCampaign(client, {
        ...body.data,
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
      });
      return reply.code(201).send({ campaignId });
    } catch (error) {
      return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
    }
  });

  app.get<{ Params: Params }>(`${base}/:campaignId`, { preHandler: requireSession }, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    const campaignId = uuid.safeParse(request.params.campaignId);
    if (!orgId.success || !campaignId.success) {
      return sendError(reply, request, 404, 'not_found', 'Campaign not found.');
    }
    try {
      return await getCampaign(client, {
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
        campaignId: campaignId.data,
      });
    } catch (error) {
      return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
    }
  });

  app.patch<{ Params: Params }>(`${base}/:campaignId`, { preHandler: requireSession }, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    const campaignId = uuid.safeParse(request.params.campaignId);
    if (!orgId.success || !campaignId.success) {
      return sendError(reply, request, 404, 'not_found', 'Campaign not found.');
    }
    const body = campaignUpdateBodySchema.safeParse(request.body);
    if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
    try {
      const version = await updateCampaign(client, {
        ...body.data,
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
        campaignId: campaignId.data,
      });
      return { version };
    } catch (error) {
      return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
    }
  });

  app.post<{ Params: Params }>(
    `${base}/:campaignId/transitions`,
    { preHandler: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const campaignId = uuid.safeParse(request.params.campaignId);
      if (!orgId.success || !campaignId.success) {
        return sendError(reply, request, 404, 'not_found', 'Campaign not found.');
      }
      const body = transitionBodySchema.safeParse(request.body);
      if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        const version = await transitionCampaign(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          campaignId: campaignId.data,
          expectedVersion: body.data.expectedVersion,
          to: body.data.to,
        });
        return { version };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    },
  );
}
