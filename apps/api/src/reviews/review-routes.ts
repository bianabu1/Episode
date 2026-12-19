import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { createStoreErrorHandler, sendError, validationMessage as zodMessage } from '../store-http-errors.ts';
import {
  REVIEW_DECISIONS,
  addComment,
  getVersionReview,
  listNotifications,
  listReviewHistory,
  markNotificationRead,
  recordReview,
} from './review-store.ts';

// HTTP surface for asset approvals, comments, and notifications (EP-0308). Identity and
// authorization come from the session; the SQL functions decide who may do what.

const uuid = z.uuid();
const NOT_FOUND = 'Asset version not found.';

const decisionBodySchema = z
  .object({ decision: z.enum(REVIEW_DECISIONS), note: z.string().max(1000).default('') })
  .strict();
const commentBodySchema = z.object({ body: z.string().trim().min(1).max(2000) }).strict();
const limitSchema = z.coerce.number().int().min(1).max(50).default(20);

const handleReviewError = createStoreErrorHandler({
  notFound: NOT_FOUND,
  versionConflict: 'This version changed. Reload and try again.',
  readOnly: 'This version is not ready for review.',
});

const handleNotificationError = createStoreErrorHandler({
  notFound: 'Notification not found.',
  versionConflict: 'This notification changed. Reload and try again.',
  readOnly: 'This notification cannot be changed.',
});

function validationMessage(error: z.ZodError): string {
  return zodMessage(error, 'Review details are invalid.');
}

type VersionParams = { orgId: string; assetId: string; versionId: string };

export function registerReviewRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);
  const routeOptions = { onRequest: requireSession };
  const versionBase = '/organizations/:orgId/assets/:assetId/versions/:versionId';

  // Parses the three path IDs, returning null when any is not a UUID.
  function parseVersionParams(params: VersionParams) {
    const orgId = uuid.safeParse(params.orgId);
    const assetId = uuid.safeParse(params.assetId);
    const versionId = uuid.safeParse(params.versionId);
    if (!orgId.success || !assetId.success || !versionId.success) return null;
    return { orgId: orgId.data, assetId: assetId.data, versionId: versionId.data };
  }

  app.get<{ Params: VersionParams }>(`${versionBase}/review`, routeOptions, async (request, reply) => {
    const ids = parseVersionParams(request.params);
    if (!ids) return sendError(reply, request, 404, 'not_found', NOT_FOUND);
    try {
      const review = await getVersionReview(client, { tokenHash: hashToken(request.sessionToken!), ...ids });
      return { review };
    } catch (error) {
      return handleReviewError(error, request, reply, { forbiddenAsNotFound: true });
    }
  });

  app.get<{ Params: VersionParams }>(`${versionBase}/review/history`, routeOptions, async (request, reply) => {
    const ids = parseVersionParams(request.params);
    if (!ids) return sendError(reply, request, 404, 'not_found', NOT_FOUND);
    try {
      const entries = await listReviewHistory(client, { tokenHash: hashToken(request.sessionToken!), ...ids });
      return { entries };
    } catch (error) {
      return handleReviewError(error, request, reply, { forbiddenAsNotFound: true });
    }
  });

  app.post<{ Params: VersionParams }>(`${versionBase}/decisions`, routeOptions, async (request, reply) => {
    const ids = parseVersionParams(request.params);
    if (!ids) return sendError(reply, request, 404, 'not_found', NOT_FOUND);
    const body = decisionBodySchema.safeParse(request.body);
    if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
    try {
      const decisionId = await recordReview(client, {
        tokenHash: hashToken(request.sessionToken!),
        ...ids,
        decision: body.data.decision,
        note: body.data.note,
      });
      return reply.code(201).send({ decisionId });
    } catch (error) {
      return handleReviewError(error, request, reply, { forbiddenAsNotFound: false });
    }
  });

  app.post<{ Params: VersionParams }>(`${versionBase}/comments`, routeOptions, async (request, reply) => {
    const ids = parseVersionParams(request.params);
    if (!ids) return sendError(reply, request, 404, 'not_found', NOT_FOUND);
    const body = commentBodySchema.safeParse(request.body);
    if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
    try {
      const commentId = await addComment(client, {
        tokenHash: hashToken(request.sessionToken!),
        ...ids,
        body: body.data.body,
      });
      return reply.code(201).send({ commentId });
    } catch (error) {
      return handleReviewError(error, request, reply, { forbiddenAsNotFound: false });
    }
  });

  app.get<{ Params: { orgId: string }; Querystring: { limit?: string } }>(
    '/organizations/:orgId/notifications',
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
      const limit = limitSchema.safeParse(request.query.limit);
      if (!limit.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(limit.error));
      try {
        const notifications = await listNotifications(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          limit: limit.data,
        });
        return { notifications };
      } catch (error) {
        return handleNotificationError(error, request, reply, { forbiddenAsNotFound: true });
      }
    },
  );

  app.post<{ Params: { orgId: string; notificationId: string } }>(
    '/organizations/:orgId/notifications/:notificationId/read',
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const notificationId = uuid.safeParse(request.params.notificationId);
      if (!orgId.success || !notificationId.success) {
        return sendError(reply, request, 404, 'not_found', 'Notification not found.');
      }
      try {
        const readAt = await markNotificationRead(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          notificationId: notificationId.data,
        });
        return { readAt };
      } catch (error) {
        return handleNotificationError(error, request, reply, { forbiddenAsNotFound: true });
      }
    },
  );
}
