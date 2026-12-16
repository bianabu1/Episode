import { loadConfig } from '@episode/config';
import { buildServer } from './server.ts';

const config = loadConfig();
const app = buildServer({ config });

// Stops accepting connections, lets in-flight requests finish, and force-exits
// if they do not finish within the configured shutdown budget.
function shutdown(signal: NodeJS.Signals): void {
  app.log.info({ signal }, 'shutting down');
  const forceExit = setTimeout(() => process.exit(1), config.SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();
  app
    .close()
    .then(() => process.exit(0))
    .catch((error: unknown) => {
      app.log.error({ err: error }, 'shutdown failed');
      process.exit(1);
    });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);

try {
  await app.listen({ host: config.API_HOST, port: config.API_PORT });
} catch (error) {
  app.log.error({ err: error }, 'API failed to start');
  process.exit(1);
}
