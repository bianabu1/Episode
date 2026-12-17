import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '@episode/config';
import {
  AuthError,
  MAX_PASSWORD_LENGTH,
  createOrganization,
  getMembership,
  listOrganizations,
  login,
  registerUser,
  revokeSession,
} from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { SESSION_COOKIE, createSessionGuard, readCookie } from './session-guard.ts';

// Strict schemas reject unknown keys, so clients cannot set server-owned fields
// such as role, user ID or organization owner (mass assignment).
const credentialsSchema = z
  .object({
    email: z.string().trim().max(254).email(),
    password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  })
  .strict();

const organizationSchema = z
  .object({
    slug: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/, 'lowercase letters, digits and hyphens'),
    name: z.string().trim().min(1).max(120),
  })
  .strict();

const uuidSchema = z.uuid();

function sendError(reply: FastifyReply, request: FastifyRequest, status: number, code: string, message: string) {
  return reply.code(status).send({ error: { code, message, requestId: request.id } });
}

function sessionCookie(token: string, maxAgeSeconds: number, config: AppConfig): string {
  const attributes = [`${SESSION_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSeconds}`];
  if (config.NODE_ENV === 'production') {
    attributes.push('Secure');
  }
  return attributes.join('; ');
}

// Registers identity endpoints. Every database call goes through the auth
// package, which resolves identity from the session token inside the database.
export function registerIdentityRoutes(app: FastifyInstance, client: SqlClient, config: AppConfig): void {
  const requireSession = createSessionGuard(client);

  app.post('/auth/register', async (request, reply) => {
    const parsed = credentialsSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, request, 400, 'validation_failed', 'Email or password is invalid.');
    }
    try {
      const userId = await registerUser(client, parsed.data.email, parsed.data.password);
      return reply.code(201).send({ userId });
    } catch (error) {
      if (error instanceof AuthError) {
        return sendError(reply, request, 400, error.code, error.message);
      }
      throw error;
    }
  });

  app.post('/auth/login', async (request, reply) => {
    const parsed = credentialsSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, request, 400, 'validation_failed', 'Email or password is invalid.');
    }
    const session = await login(client, parsed.data.email, parsed.data.password, config.SESSION_TTL_HOURS);
    if (!session) {
      // Same message for unknown email and wrong password (no account enumeration).
      return sendError(reply, request, 401, 'invalid_credentials', 'Email or password is incorrect.');
    }
    reply.header('set-cookie', sessionCookie(session.token, config.SESSION_TTL_HOURS * 60 * 60, config));
    return reply.code(200).send({ userId: session.userId });
  });

  app.post('/auth/logout', async (request, reply) => {
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    if (token) {
      await revokeSession(client, token);
    }
    reply.header('set-cookie', sessionCookie('', 0, config));
    return reply.code(204).send();
  });

  app.get('/me', { preHandler: requireSession }, async (request) => {
    const organizations = await listOrganizations(client, request.sessionToken!);
    return { userId: request.userId, organizations };
  });

  app.get('/organizations', { preHandler: requireSession }, async (request) => {
    const organizations = await listOrganizations(client, request.sessionToken!);
    return { organizations };
  });

  app.post('/organizations', { preHandler: requireSession }, async (request, reply) => {
    const parsed = organizationSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, request, 400, 'validation_failed', 'Organization slug or name is invalid.');
    }
    try {
      const id = await createOrganization(client, request.sessionToken!, parsed.data.slug, parsed.data.name);
      return reply.code(201).send({ id });
    } catch (error) {
      if (error instanceof AuthError) {
        return sendError(reply, request, 400, error.code, error.message);
      }
      throw error;
    }
  });

  // Non-members get the same 404 as a missing organization, so IDs cannot be probed.
  app.get<{ Params: { orgId: string } }>(
    '/organizations/:orgId',
    { preHandler: requireSession },
    async (request, reply) => {
      const orgId = uuidSchema.safeParse(request.params.orgId);
      const membership = orgId.success ? await getMembership(client, request.sessionToken!, orgId.data) : null;
      if (!membership) {
        return sendError(reply, request, 404, 'not_found', 'Organization not found.');
      }
      return { organizationId: membership.organizationId, role: membership.role };
    },
  );
}
