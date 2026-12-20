import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

// Maps SQLSTATE signals raised by tenant-scoped SQL functions to HTTP responses.
// Reads return 404 for non-members (42501) so organization IDs cannot be probed.
// Writes return 403 so members learn why an action was refused.

export function sendError(reply: FastifyReply, request: FastifyRequest, status: number, code: string, message: string) {
  return reply.code(status).send({ error: { code, message, requestId: request.id } });
}

export function validationMessage(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

export type StoreErrorMessages = {
  notFound: string;
  versionConflict: string;
  readOnly: string;
};

export function createStoreErrorHandler(messages: StoreErrorMessages) {
  return function handleStoreError(
    error: unknown,
    request: FastifyRequest,
    reply: FastifyReply,
    options: { forbiddenAsNotFound: boolean },
  ) {
    const code = (error as { code?: unknown } | null)?.code;
    if (typeof code !== 'string') throw error;
    const message = error instanceof Error ? error.message : '';
    switch (code) {
      case '42501':
        return options.forbiddenAsNotFound
          ? sendError(reply, request, 404, 'not_found', messages.notFound)
          : sendError(reply, request, 403, 'forbidden', 'You are not allowed to do that.');
      case 'P0002':
        return sendError(reply, request, 404, 'not_found', messages.notFound);
      case 'P0409':
        return sendError(reply, request, 409, 'version_conflict', messages.versionConflict);
      case '55000':
        return sendError(reply, request, 409, 'read_only', messages.readOnly);
      case '22023':
        return sendError(reply, request, 422, 'invalid_request', message);
      case '53400':
        return sendError(reply, request, 409, 'cap_reached', message);
      default:
        throw error;
    }
  };
}
