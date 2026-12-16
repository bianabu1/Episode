import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { loadConfig } from '@episode/config';
import { buildServer } from '../src/server.ts';

describe('request correlation and error model', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('echoes a safe caller-supplied request ID', async () => {
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }) });
    const response = await app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { 'x-request-id': 'trace-abc.123' },
    });
    expect(response.headers['x-request-id']).toBe('trace-abc.123');
  });

  it('replaces an unsafe caller-supplied request ID with a generated one', async () => {
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }) });
    const response = await app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { 'x-request-id': 'bad value with spaces' },
    });
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns the typed error shape for unknown routes', async () => {
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }) });
    const response = await app.inject({ method: 'GET', url: '/missing' });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: 'not_found', message: 'Route not found.', requestId: response.headers['x-request-id'] },
    });
  });

  it('hides internal error messages behind a generic 500 response', async () => {
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }) });
    app.get('/boom', async () => {
      throw new Error('password=hunter2 stack detail');
    });
    const response = await app.inject({ method: 'GET', url: '/boom' });
    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain('hunter2');
    expect(response.json().error).toMatchObject({ code: 'internal_error', message: 'Internal server error.' });
  });
});
