import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { createStoreErrorHandler, sendError, validationMessage as zodMessage } from '../store-http-errors.ts';
import {
  createScene,
  listSceneReferences,
  listSceneResolutions,
  MAX_SCENE_REFERENCES,
  recordSceneResolution,
  referenceItemSchema,
  setSceneReferences,
  toResolverInput,
} from './scene-store.ts';
import { resolveReferences } from './reference-resolver.ts';

// HTTP surface for scene reference integration (EP-0321). Resolution runs on the server from the
// stored list, so a client cannot send its own send/drop decisions. No model provider is called here.

const uuid = z.uuid();

const createBodySchema = z.object({ title: z.string().trim().min(1).max(120) }).strict();

const setReferencesBodySchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    items: z.array(referenceItemSchema).max(MAX_SCENE_REFERENCES),
  })
  .strict();

const resolveBodySchema = z
  .object({ providerLimit: z.number().int().min(1).max(MAX_SCENE_REFERENCES).nullable().default(null) })
  .strict();

const handleStoreError = createStoreErrorHandler({
  notFound: 'Scene not found.',
  versionConflict: 'The references were changed by someone else. Reload and try again.',
  readOnly: 'This organization is read-only.',
});

const validationMessage = (error: z.ZodError) => zodMessage(error, 'Scene references are invalid.');

type Params = { orgId: string; sceneId: string };

export function registerSceneRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);
  const base = '/organizations/:orgId/scenes';
  const scenePath = `${base}/:sceneId`;

  app.post<{ Params: { orgId: string } }>(base, { onRequest: requireSession }, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
    const body = createBodySchema.safeParse(request.body);
    if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
    try {
      const sceneId = await createScene(client, {
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
        title: body.data.title,
      });
      return reply.code(201).send({ sceneId, referencesVersion: 1 });
    } catch (error) {
      return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
    }
  });

  app.get<{ Params: Params }>(
    `${scenePath}/references`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const sceneId = uuid.safeParse(request.params.sceneId);
      if (!orgId.success || !sceneId.success)
        return sendError(reply, request, 404, 'not_found', 'Scene not found.');
      try {
        return await listSceneReferences(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          sceneId: sceneId.data,
        });
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
      }
    }
  );

  // Replaces the whole list. Reordering is a replacement with the same items in a new order.
  app.put<{ Params: Params }>(
    `${scenePath}/references`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const sceneId = uuid.safeParse(request.params.sceneId);
      if (!orgId.success || !sceneId.success)
        return sendError(reply, request, 404, 'not_found', 'Scene not found.');
      const body = setReferencesBodySchema.safeParse(request.body);
      if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        const referencesVersion = await setSceneReferences(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          sceneId: sceneId.data,
          expectedVersion: body.data.expectedVersion,
          items: body.data.items,
        });
        return { referencesVersion };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    }
  );

  app.post<{ Params: Params }>(
    `${scenePath}/resolve`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const sceneId = uuid.safeParse(request.params.sceneId);
      if (!orgId.success || !sceneId.success)
        return sendError(reply, request, 404, 'not_found', 'Scene not found.');
      const body = resolveBodySchema.safeParse(request.body ?? {});
      if (!body.success) return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        const tokenHash = hashToken(request.sessionToken!);
        const list = await listSceneReferences(client, { tokenHash, orgId: orgId.data, sceneId: sceneId.data });
        const resolution = resolveReferences(toResolverInput(list.references), body.data.providerLimit);
        const resolutionId = await recordSceneResolution(client, {
          tokenHash,
          orgId: orgId.data,
          sceneId: sceneId.data,
          referencesVersion: list.referencesVersion,
          resolution,
          providerLimit: body.data.providerLimit,
        });
        return reply.code(201).send({
          resolutionId,
          referencesVersion: list.referencesVersion,
          ...resolution,
        });
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    }
  );

  app.get<{ Params: Params }>(
    `${scenePath}/resolutions`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const sceneId = uuid.safeParse(request.params.sceneId);
      if (!orgId.success || !sceneId.success)
        return sendError(reply, request, 404, 'not_found', 'Scene not found.');
      try {
        const resolutions = await listSceneResolutions(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          sceneId: sceneId.data,
        });
        return { resolutions };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
      }
    }
  );
}
