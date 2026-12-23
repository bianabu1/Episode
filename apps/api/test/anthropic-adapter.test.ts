import { describe, expect, it, vi } from 'vitest';
import { ProviderError } from '../src/providers/adapter-contract.ts';
import { ANTHROPIC_MESSAGES_URL, createAnthropicAdapter } from '../src/providers/anthropic-adapter.ts';

// EP-0408 harness, offline checks. These use a fake fetch, so they prove the request shape and the
// error mapping only. They do not verify the live provider; see anthropic.live.test.ts.

const request = { idempotencyKey: 'key-1', prompt: 'Write one line.' };

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}

function adapterWith(fetchImpl: typeof fetch) {
  return createAnthropicAdapter({ apiKey: 'test-key-not-real', model: 'test-model', maxTokens: 64, priceCentsPerOutputToken: 0.5, fetchImpl });
}

describe('Anthropic adapter request and result', () => {
  it('sends the Messages request and returns the text and usage', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { id: 'msg_1', content: [{ type: 'text', text: 'Hello.' }], usage: { output_tokens: 7 } }));
    const adapter = adapterWith(fetchImpl as unknown as typeof fetch);

    const { jobId } = await adapter.submit(request);
    expect(jobId).toBe('msg_1');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ANTHROPIC_MESSAGES_URL);
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('test-key-not-real');
    expect(JSON.parse(init.body as string)).toMatchObject({ model: 'test-model', max_tokens: 64, messages: [{ role: 'user', content: request.prompt }] });

    expect((await adapter.result(jobId)).toString('utf8')).toBe('Hello.');
    expect(await adapter.usage(jobId)).toEqual({ units: 7, unitKind: 'output_token', costUsdCents: 4 });
    expect(await adapter.status(jobId)).toEqual({ state: 'succeeded' });
  });

  it('returns the stored job for a repeated idempotency key without a second call', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { id: 'msg_2', content: [{ type: 'text', text: 'x' }], usage: { output_tokens: 1 } }));
    const adapter = adapterWith(fetchImpl as unknown as typeof fetch);

    const first = await adapter.submit(request);
    const second = await adapter.submit(request);
    expect(second.jobId).toBe(first.jobId);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refuses an empty prompt before any call', () => {
    const adapter = adapterWith((async () => jsonResponse(200, {})) as unknown as typeof fetch);
    expect(adapter.validate({ idempotencyKey: 'k', prompt: '   ' })).toMatchObject({ kind: 'invalid_request', retry: 'terminal' });
  });
});

describe('Anthropic adapter error mapping', () => {
  async function failureOf(response: Response | Error): Promise<ProviderError> {
    const fetchImpl = (async () => {
      if (response instanceof Error) throw response;
      return response;
    }) as unknown as typeof fetch;
    try {
      await adapterWith(fetchImpl).submit(request);
    } catch (error) {
      return error as ProviderError;
    }
    throw new Error('expected a failure');
  }

  it('maps 429 to rate_limited with the retry-after delay', async () => {
    const error = await failureOf(jsonResponse(429, {}, { 'retry-after': '3' }));
    expect(error).toMatchObject({ kind: 'rate_limited', retry: 'retry_after', retryAfterMs: 3000 });
  });

  it('maps 401 to auth, terminal, without echoing the key', async () => {
    const error = await failureOf(jsonResponse(401, {}));
    expect(error).toMatchObject({ kind: 'auth', retry: 'terminal' });
    expect(error.message).not.toContain('test-key-not-real');
  });

  it('maps 5xx to unavailable and retryable', async () => {
    expect(await failureOf(jsonResponse(503, {}))).toMatchObject({ kind: 'unavailable', retry: 'retryable' });
  });

  it('treats a timeout as reconcile_first, because the job may exist', async () => {
    const timeout = new Error('timed out');
    timeout.name = 'TimeoutError';
    expect(await failureOf(timeout as Error)).toMatchObject({ kind: 'timeout', retry: 'reconcile_first' });
  });
});
