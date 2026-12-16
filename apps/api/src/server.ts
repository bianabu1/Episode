import Fastify, { type FastifyInstance } from 'fastify';
import type { AppConfig } from '@episode/config';

export interface BuildServerOptions {
  config: AppConfig;
  // Readiness checks (for example, database ping) are injected so tests stay
  // hermetic and the server does not depend on a running database.
  readinessChecks?: Array<() => Promise<void>>;
}

export function buildServer({ config, readinessChecks = [] }: BuildServerOptions): FastifyInstance {
  const app = Fastify({
    logger:
      config.NODE_ENV === 'test'
        ? false
        : {
            level: config.LOG_LEVEL,
            redact: {
              paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
              censor: '[REDACTED]',
            },
          },
  });

  // Liveness: the process is up. It never checks dependencies.
  app.get('/health/live', async () => ({ status: 'ok' }));

  // Readiness: every injected dependency check must pass.
  app.get('/health/ready', async (_request, reply) => {
    try {
      for (const check of readinessChecks) {
        await check();
      }
      return { status: 'ready' };
    } catch {
      // Dependency error details stay in server logs, not in the response.
      reply.code(503);
      return { status: 'not_ready' };
    }
  });

  return app;
}
