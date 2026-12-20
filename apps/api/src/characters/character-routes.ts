import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { createStoreErrorHandler, sendError, validationMessage as zodMessage } from '../store-http-errors.ts';
import {
  addCharacterProfileVersion,
  createCharacterProfile,
  listCharacterProfileVersions,
  listCharacterProfiles,
  listCharacterUses,
  recordCharacterUse,
} from './character-store.ts';

// HTTP surface for character profiles (EP-0320). A scene records the profile version it used, so
// later edits never change what an earlier scene was made from. No model provider is called here.

const uuid = z.uuid();

const versionFields = {
  description: z.string().max(500).default(''),
  appearance: z
    .record(z.string().trim().min(1).max(40), z.string().max(120))
    .default({}),
  outfits: z
    .array(z.object({ name: z.string().trim().min(1).max(60), description: z.string().max(200) }).strict())
    .max(20)
    .default([]),
  referenceAssetIds: z.array(uuid).max(20).default([]),
};

const createBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    series: z.string().trim().max(120).default(''),
    ...versionFields,
  })
  .strict();

const newVersionBodySchema = z
  .object({ expectedVersion: z.number().int().min(1), ...versionFields })
  .strict();

const useBodySchema = z
  .object({ profileVersion: z.number().int().min(1), context: z.string().trim().min(1).max(200) })
  .strict();

const handleStoreError = createStoreErrorHandler({
  notFound: 'Character profile not found.',
  versionConflict: 'This character was changed by someone else. Reload and try again.',
  readOnly: 'This organization is read-only.',
});

const validationMessage = (error: z.ZodError) => zodMessage(error, 'Character details are invalid.');

type Params = { orgId: string; profileId: string };

export function registerCharacterRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);
  const base = '/organizations/:orgId/characters';
  const profilePath = `${base}/:profileId`;

  app.get<{ Params: { orgId: string } }>(base, { onRequest: requireSession }, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
    try {
      const profiles = await listCharacterProfiles(client, {
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
      });
      return { profiles };
    } catch (error) {
      return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
    }
  });

  app.post<{ Params: { orgId: string } }>(
    base,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
      const body = createBodySchema.safeParse(request.body);
      if (!body.success)
        return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        const profileId = await createCharacterProfile(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          ...body.data,
        });
        return reply.code(201).send({ profileId, version: 1 });
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    }
  );

  app.get<{ Params: Params }>(
    `${profilePath}/versions`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const profileId = uuid.safeParse(request.params.profileId);
      if (!orgId.success || !profileId.success)
        return sendError(reply, request, 404, 'not_found', 'Character profile not found.');
      try {
        const versions = await listCharacterProfileVersions(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          profileId: profileId.data,
        });
        return { versions };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
      }
    }
  );

  // Append-only: each edit is a new version row. A stale expectedVersion gets 409, never a silent overwrite.
  app.post<{ Params: Params }>(
    `${profilePath}/versions`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const profileId = uuid.safeParse(request.params.profileId);
      if (!orgId.success || !profileId.success)
        return sendError(reply, request, 404, 'not_found', 'Character profile not found.');
      const body = newVersionBodySchema.safeParse(request.body);
      if (!body.success)
        return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        const version = await addCharacterProfileVersion(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          profileId: profileId.data,
          ...body.data,
        });
        return reply.code(201).send({ version });
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    }
  );

  app.post<{ Params: Params }>(
    `${profilePath}/uses`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const profileId = uuid.safeParse(request.params.profileId);
      if (!orgId.success || !profileId.success)
        return sendError(reply, request, 404, 'not_found', 'Character profile not found.');
      const body = useBodySchema.safeParse(request.body);
      if (!body.success)
        return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        const useId = await recordCharacterUse(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          profileId: profileId.data,
          profileVersion: body.data.profileVersion,
          context: body.data.context,
        });
        return reply.code(201).send({ useId });
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    }
  );

  app.get<{ Params: Params }>(
    `${profilePath}/uses`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const profileId = uuid.safeParse(request.params.profileId);
      if (!orgId.success || !profileId.success)
        return sendError(reply, request, 404, 'not_found', 'Character profile not found.');
      try {
        const uses = await listCharacterUses(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          profileId: profileId.data,
        });
        return { uses };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
      }
    }
  );
}
