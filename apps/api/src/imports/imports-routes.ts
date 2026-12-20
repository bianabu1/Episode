import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { sendError } from '../store-http-errors.ts';
import { OWNERSHIP_BASES, SOURCE_KINDS, listImports, recordImport } from './imports-store.ts';

// Provenance is free-form metadata, so it is capped to keep rows small and bounded.
const MAX_PROVENANCE_BYTES = 4096;

const uuid = z.uuid();
const importBody = z
  .object({
    accountId: z.uuid(),
    sourceKind: z.enum(SOURCE_KINDS),
    sourceLabel: z.string().trim().min(1).max(200),
    ownershipBasis: z.enum(OWNERSHIP_BASES),
    rightsHolder: z.string().trim().min(1).max(200),
    rightsExpiresOn: z.iso.date().nullable().default(null),
    provenance: z
      .record(z.string(), z.unknown())
      .default({})
      .refine((value) => JSON.stringify(value).length <= MAX_PROVENANCE_BYTES, {
        message: 'Provenance is too large.',
      }),
  })
  .strict();

function errorCode(error: unknown): unknown {
  return (error as { code?: unknown } | null)?.code;
}

export function registerImportRoutes(app: FastifyInstance, client: SqlClient): void {
  const requireSession = createSessionGuard(client);

  app.get<{ Params: { orgId: string } }>(
    '/organizations/:orgId/imports',
    { preHandler: requireSession },
    async (request: FastifyRequest<{ Params: { orgId: string } }>, reply: FastifyReply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Imports not found.');
      try {
        const imports = await listImports(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
        });
        return { imports };
      } catch (error) {
        if (errorCode(error) === '42501' || errorCode(error) === 'P0002') {
          return sendError(reply, request, 404, 'not_found', 'Imports not found.');
        }
        throw error;
      }
    }
  );

  app.post<{ Params: { orgId: string } }>(
    '/organizations/:orgId/imports',
    { preHandler: requireSession },
    async (request: FastifyRequest<{ Params: { orgId: string } }>, reply: FastifyReply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
      const body = importBody.safeParse(request.body);
      if (!body.success) {
        return sendError(reply, request, 422, 'invalid_request', 'Import details are not valid.');
      }
      try {
        await recordImport(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          accountId: body.data.accountId,
          sourceKind: body.data.sourceKind,
          sourceLabel: body.data.sourceLabel,
          ownershipBasis: body.data.ownershipBasis,
          rightsHolder: body.data.rightsHolder,
          rightsExpiresOn: body.data.rightsExpiresOn,
          provenance: body.data.provenance,
        });
        return reply.code(201).send();
      } catch (error) {
        const code = errorCode(error);
        if (code === '42501') {
          return sendError(
            reply,
            request,
            403,
            'forbidden',
            'You cannot record imports for this organization.'
          );
        }
        if (code === 'P0002') {
          return sendError(reply, request, 404, 'not_found', 'Account not found.');
        }
        if (code === '22023') {
          return sendError(
            reply,
            request,
            422,
            'invalid_request',
            'Import ownership or rights are not valid.'
          );
        }
        throw error;
      }
    }
  );
}
