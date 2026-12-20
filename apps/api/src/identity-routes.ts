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
import { createFailureBudget } from './failure-budget.ts';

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
    workspaceKind: z.enum(['agency', 'direct_brand']).default('agency'),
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
// An IPv6 client controls a whole /64 of addresses, so its rate limit applies per /64.
// Expands "::" so the first four groups are always the /64 prefix.
export function loginRateKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  if (ip.includes('.')) return ip;
  const [head, tail = ''] = ip.split('::');
  const headGroups = head ? head.split(':') : [];
  const tailGroups = tail ? tail.split(':') : [];
  const missing = 8 - headGroups.length - tailGroups.length;
  const groups = [...headGroups, ...Array<string>(Math.max(missing, 0)).fill('0'), ...tailGroups];
  return groups
    .slice(0, 4)
    .map((group) => group.padStart(4, '0').toLowerCase())
    .join(':');
}

export function registerIdentityRoutes(app: FastifyInstance, client: SqlClient, config: AppConfig): void {
  const requireSession = createSessionGuard(client);
  // Per client key: at most 20 failed logins per hour, about 480 guesses a day across all accounts.
  const loginFailures = createFailureBudget({ maxFailures: 20, windowMs: 60 * 60 * 1000 });

  // Rate limits apply per client IP to the credential endpoints. Login is keyed by IP
  // only, so one IP cannot spray guesses across many accounts. Per-account brute force
  // is handled by the database lockout in packages/auth.
  app.register(async (scoped) => {
    await scoped.register(rateLimit, { global: false });
    const registerLimit = {
      config: { rateLimit: { max: 30, timeWindow: '1 minute', cache: 50_000 } },
    };
    const loginLimit = {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: '1 minute',
          // Larger LRU than the default, since keys are one per client IP.
          cache: 50_000,
          keyGenerator: (request: FastifyRequest) => loginRateKey(request.ip),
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
      const budgetKey = loginRateKey(request.ip);
      // The attempt is reserved before the password check, so concurrent requests cannot overshoot the budget.
      if (!loginFailures.tryAcquire(budgetKey)) {
        return sendError(reply, request, 429, 'rate_limited', 'Too many failed sign-in attempts. Try again later.');
      }
      const session = await login(client, parsed.data.email, parsed.data.password, config.SESSION_TTL_HOURS);
      if (!session) {
        // Same message for unknown email, locked account and wrong password (no account enumeration).
        return sendError(reply, request, 401, 'invalid_credentials', 'Email or password is incorrect.');
      }
      loginFailures.release(budgetKey);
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
      const id = await createOrganization(
        client,
        request.sessionToken!,
        parsed.data.slug,
        parsed.data.name,
        parsed.data.workspaceKind,
      );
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
