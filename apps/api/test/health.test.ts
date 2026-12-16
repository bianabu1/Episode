import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { loadConfig } from '@episode/config';
import { buildServer } from '../src/server.ts';

describe('health endpoints', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('reports liveness without checking dependencies', async () => {
    app = buildServer({
      config: loadConfig({ NODE_ENV: 'test' }),
      readinessChecks: [() => Promise.reject(new Error('db down'))],
    });
    const response = await app.inject({ method: 'GET', url: '/health/live' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('reports ready when every readiness check passes', async () => {
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }), readinessChecks: [async () => {}] });
    const response = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ready' });
  });

  it('returns 503 without leaking the dependency error when a check fails', async () => {
    app = buildServer({
      config: loadConfig({ NODE_ENV: 'test' }),
      readinessChecks: [() => Promise.reject(new Error('password=hunter2 connection refused'))],
    });
    const response = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(response.statusCode).toBe(503);
    expect(response.body).not.toContain('hunter2');
    expect(response.json()).toEqual({ status: 'not_ready' });
  });
});
