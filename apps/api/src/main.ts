import { loadConfig } from '@episode/config';
import { buildServer } from './server.ts';

const config = loadConfig();
const app = buildServer({ config });

try {
  await app.listen({ host: config.API_HOST, port: config.API_PORT });
} catch (error) {
  app.log.error({ err: error }, 'API failed to start');
  process.exit(1);
}
