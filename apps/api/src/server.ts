import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { AppConfig } from '@episode/config';
import type { SqlClient } from '@episode/db';
import { registerAccountRoutes } from './briefs/account-routes.ts';
import { registerCampaignRoutes } from './campaigns/campaign-routes.ts';
import { registerAssetRoutes } from './assets/asset-routes.ts';
import { registerCharacterRoutes } from './characters/character-routes.ts';
import { registerSceneRoutes } from './scenes/scene-routes.ts';
import { createMemoryAssetStorage, type AssetModerator, type AssetScanner, type AssetStorage } from './assets/asset-storage.ts';
import { registerIdentityRoutes } from './identity-routes.ts';
import { registerNotificationRoutes } from './notifications/notification-routes.ts';
import { registerReviewRoutes } from './reviews/review-routes.ts';
import { registerOverviewRoutes } from './overview/overview-routes.ts';
import { registerSettingsRoutes } from './settings/settings-routes.ts';
import { registerTeamRoutes } from './teams/team-routes.ts';
import { registerWorkspaceRoutes } from './workspace/workspace-routes.ts';
import { registerOnboardingRoutes } from './onboarding/onboarding-routes.ts';
import { registerBillingRoutes } from './billing/billing-routes.ts';
import { registerPlatformFinanceRoutes } from './platform/finance-routes.ts';
import { registerImportRoutes } from './imports/imports-routes.ts';

export interface BuildServerOptions {
  config: AppConfig;
  // Readiness checks (for example, database ping) are injected so tests stay
  // hermetic and the server does not depend on a running database.
  readinessChecks?: Array<() => Promise<void>>;
  // When provided, identity endpoints are registered against this client.
  db?: SqlClient;
  // Defaults to in-memory storage, which is not durable. A durable adapter is required in production.
  assetStorage?: AssetStorage;
  // Without a scanner, uploads stay pending and cannot be downloaded (fail closed).
  assetScanner?: AssetScanner;
  // Optional content moderation. No moderation provider is verified yet (ADR 0049).
  assetModerator?: AssetModerator;
}

// Caller-supplied IDs are accepted only in a safe shape, so logs cannot be
// flooded with arbitrary strings.
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

export function buildServer({
  config,
  readinessChecks = [],
  db,
  assetStorage = createMemoryAssetStorage(),
  assetScanner,
  assetModerator,
}: BuildServerOptions): FastifyInstance {
  // Outside development and test, uploads must be both scanned and moderated before they can be clean.
  if (config.NODE_ENV !== 'development' && config.NODE_ENV !== 'test' && (!assetScanner || !assetModerator)) {
    throw new Error('An asset scanner and moderator must be configured outside development and test.');
  }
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
    requestIdHeader: false,
    genReqId: (request) => {
      const supplied = request.headers['x-request-id'];
      return typeof supplied === 'string' && REQUEST_ID_PATTERN.test(supplied) ? supplied : randomUUID();
    },
    requestTimeout: config.REQUEST_TIMEOUT_MS,
    connectionTimeout: config.REQUEST_TIMEOUT_MS,
    forceCloseConnections: 'idle',
  });

  // Every response carries the correlation ID so a client report can be matched
  // to server logs.
  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-request-id', request.id);
    return payload;
  });

  // One error shape for every failure. Internal details stay in logs.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const statusCode = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    if (statusCode >= 500) {
      request.log.error({ err: error }, 'unhandled request error');
    }
    reply.code(statusCode).send({
      error: {
        code: statusCode >= 500 ? 'internal_error' : (error.code ?? 'request_error').toLowerCase(),
        message: statusCode >= 500 ? 'Internal server error.' : error.message,
        requestId: request.id,
      },
    });
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({
      error: { code: 'not_found', message: 'Route not found.', requestId: request.id },
    });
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

  if (db) {
    registerIdentityRoutes(app, db, config);
    registerCampaignRoutes(app, db);
    registerAccountRoutes(app, db);
    registerAssetRoutes(app, db, { storage: assetStorage, scanner: assetScanner, moderator: assetModerator });
    registerCharacterRoutes(app, db);
    registerSceneRoutes(app, db);
    registerReviewRoutes(app, db);
    registerTeamRoutes(app, db);
    registerNotificationRoutes(app, db);
    registerOverviewRoutes(app, db);
    registerSettingsRoutes(app, db);
    registerWorkspaceRoutes(app, db);
    registerOnboardingRoutes(app, db, { stallHours: config.ONBOARDING_STALL_HOURS });
    registerBillingRoutes(app, db, { billingEnabled: config.BILLING_ENABLED });
    registerPlatformFinanceRoutes(app, db);
    registerImportRoutes(app, db);
  }

  return app;
}
