import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { summarizeChecklist } from './checklist.ts';
import { getOnboardingFacts } from './onboarding-store.ts';

// Non-members, client viewers, and unknown accounts all get the same 404 so IDs cannot be probed.

const uuid = z.uuid();
const querySchema = z.object({ accountId: uuid.optional() });

export interface OnboardingRouteOptions {
  stallHours: number;
  now?: () => Date;
}

export function registerOnboardingRoutes(
  app: FastifyInstance,
  client: SqlClient,
  options: OnboardingRouteOptions
): void {
  const requireSession = createSessionGuard(client);
  const now = options.now ?? (() => new Date());

  app.get<{ Params: { orgId: string }; Querystring: { accountId?: string } }>(
    '/organizations/:orgId/onboarding',
    { preHandler: requireSession },
    async (
      request: FastifyRequest<{
        Params: { orgId: string };
        Querystring: { accountId?: string };
      }>,
      reply: FastifyReply
    ) => {
      const notFound = () =>
        reply.code(404).send({
          error: {
            code: 'not_found',
            message: 'Onboarding not found.',
            requestId: request.id,
          },
        });

      const orgId = uuid.safeParse(request.params.orgId);
      const query = querySchema.safeParse(request.query);
      if (!orgId.success || !query.success) return notFound();

      try {
        const accountId = query.data.accountId ?? null;
        const facts = await getOnboardingFacts(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          accountId,
        });
        const onboarding = summarizeChecklist({
          facts,
          accountScoped: accountId !== null,
          now: now(),
          stallHours: options.stallHours,
        });
        return { onboarding };
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        if (code === '42501' || code === 'P0002') return notFound();
        throw error;
      }
    }
  );
}
