import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import rateLimit from '@fastify/rate-limit';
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
  // Secure is on for every environment except explicit local development and tests.
  if (config.NODE_ENV !== 'development' && config.NODE_ENV !== 'test') {
    attributes.push('Secure');
  }
  return attributes.join('; ');
}

// Registers identity endpoints. Every database call goes through the auth
// package, which resolves identity from the session token inside the database.
export function registerIdentityRoutes(app: FastifyInstance, client: SqlClient, config: AppConfig): void {
  const requireSession = createSessionGuard(client);

  // Rate limits apply per client IP to the credential endpoints (brute force and account probing).
  // Login is also keyed by the submitted email so one busy IP cannot lock out unrelated accounts.
  app.register(async (scoped) => {
    await scoped.register(rateLimit, { global: false });
    const registerLimit = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };
    const loginLimit = {
      config: {
        rateLimit: {
          max: 20,
          timeWindow: '1 minute',
          // Larger LRU so a flood of junk emails needs far more requests to evict a real counter.
          cache: 50_000,
          // preHandler runs after body parsing, so the email is available to the key.
          hook: 'preHandler' as const,
          keyGenerator: (request: FastifyRequest) => {
            const email = (request.body as { email?: unknown } | undefined)?.email;
            return `${request.ip}:${typeof email === 'string' ? email.trim().toLowerCase() : ''}`;
          },
        },
      },
    };

    // Same 202 for new and existing emails, so the response cannot reveal which accounts exist.
    scoped.post('/auth/register', registerLimit, async (request, reply) => {
      const parsed = credentialsSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(reply, request, 400, 'validation_failed', 'Email or password is invalid.');
      }
      try {
        await registerUser(client, parsed.data.email, parsed.data.password);
      } catch (error) {
        if (error instanceof AuthError && error.code === 'password_policy') {
          return sendError(reply, request, 400, 'validation_failed', 'Email or password is invalid.');
        }
        if (!(error instanceof AuthError) || error.code !== 'registration_failed') {
          throw error;
        }
      }
      return reply.code(202).send({ accepted: true });
    });

    scoped.post('/auth/login', loginLimit, async (request, reply) => {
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
