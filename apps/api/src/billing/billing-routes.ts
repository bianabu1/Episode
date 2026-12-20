import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { sendError } from '../store-http-errors.ts';
import { PAID_PLAN_KEYS, changePlan, getSubscription } from './billing-store.ts';

// Non-members and roles without billing access get the same 404 so IDs cannot be probed.
// Plan changes are owner-only; the store raises 42501 for other roles, which maps to 403.

const uuid = z.uuid();
const changePlanBody = z.object({ planKey: z.enum(PAID_PLAN_KEYS) }).strict();

export interface BillingRouteOptions {
  billingEnabled: boolean;
}

export function registerBillingRoutes(
  app: FastifyInstance,
  client: SqlClient,
  options: BillingRouteOptions
): void {
  const requireSession = createSessionGuard(client);

  app.get<{ Params: { orgId: string } }>(
    '/organizations/:orgId/subscription',
    { preHandler: requireSession },
    async (request: FastifyRequest<{ Params: { orgId: string } }>, reply: FastifyReply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Subscription not found.');
      try {
        const subscription = await getSubscription(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
        });
        return { subscription };
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        if (code === '42501' || code === 'P0002') {
          return sendError(reply, request, 404, 'not_found', 'Subscription not found.');
        }
        throw error;
      }
    }
  );

  app.post<{ Params: { orgId: string } }>(
    '/organizations/:orgId/subscription/plan',
    { preHandler: requireSession },
    async (request: FastifyRequest<{ Params: { orgId: string } }>, reply: FastifyReply) => {
      if (!options.billingEnabled) {
        return sendError(reply, request, 403, 'billing_disabled', 'Plan changes are not available yet.');
      }
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
      const body = changePlanBody.safeParse(request.body);
      if (!body.success) {
        return sendError(reply, request, 422, 'invalid_request', 'Choose a valid paid plan.');
      }
      try {
        await changePlan(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          planKey: body.data.planKey,
        });
        return reply.code(204).send();
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        if (code === '42501') {
          return sendError(reply, request, 403, 'forbidden', 'Only the owner can change the plan.');
        }
        if (code === 'P0002') {
          return sendError(reply, request, 404, 'not_found', 'Organization not found.');
        }
        if (code === '55000') {
          return sendError(reply, request, 409, 'read_only', 'This subscription cannot change plan.');
        }
        throw error;
      }
    }
  );
}
