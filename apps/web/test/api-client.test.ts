import { describe, expect, it } from 'vitest';
import { ApiError, createApiClient } from '../src/lib/api-client.ts';

const client = (fetchImpl: typeof fetch) =>
  createApiClient({ baseUrl: 'http://api.test', timeoutMs: 1000, fetchImpl });

describe('api client', () => {
  it('returns parsed JSON on success', async () => {
    const api = client(async () => Response.json({ status: 'ok' }));
    await expect(api.get('/health/live')).resolves.toEqual({ status: 'ok' });
  });

  it('normalizes API error bodies and keeps the request id', async () => {
    const api = client(
      async () =>
        new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Missing.' } }), {
          status: 404,
          headers: { 'content-type': 'application/json', 'x-request-id': 'req-1' },
        }),
    );
    const error = await api.get('/nope').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'NOT_FOUND', message: 'Missing.', requestId: 'req-1' });
  });

  it('reports a network failure as NETWORK_ERROR', async () => {
    const api = client(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(api.get('/x')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });

  it('reports an aborted request as TIMEOUT', async () => {
    const api = client(async () => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    await expect(api.get('/x')).rejects.toMatchObject({ code: 'TIMEOUT', status: 0 });
  });

  it('sends JSON bodies for PATCH and surfaces a 409 version conflict', async () => {
    const seen: { method?: string; contentType?: string | null; body?: unknown } = {};
    const api = client(async (_url, init) => {
      seen.method = init?.method;
      seen.contentType = new Headers(init?.headers).get('content-type');
      seen.body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ error: { code: 'CONFLICT', message: 'Changed elsewhere.' } }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      });
    });
    const error = await api.patch('/c/1', { title: 'New', expectedVersion: 2 }).catch((caught: unknown) => caught);
    expect(seen).toEqual({ method: 'PATCH', contentType: 'application/json', body: { title: 'New', expectedVersion: 2 } });
    expect(error).toMatchObject({ status: 409, code: 'CONFLICT' });
  });

  it('posts a JSON body and returns the parsed response', async () => {
    const api = client(async (_url, init) => {
      expect(init?.method).toBe('POST');
      expect(init?.body).toBe('{"accountId":"a"}');
      return Response.json({ campaignId: 'c1' }, { status: 201 });
    });
    await expect(api.post('/c', { accountId: 'a' })).resolves.toEqual({ campaignId: 'c1' });
  });
});
