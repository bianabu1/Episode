import { describe, expect, it, vi } from 'vitest';
import { createInMemoryQueue, drainQueue } from '../src/providers/queue.ts';
import {
  createWebhookReceiver,
  signWebhook,
  verifyWebhookSignature,
  type JobStateStore,
} from '../src/providers/webhooks.ts';

const SECRET = 'test-secret';
const NOW = 1_800_000_000_000;

function memoryStore(initial: Record<string, 'reserved' | 'dispatched'>): JobStateStore & {
  states: Map<string, string>;
} {
  const states = new Map<string, string>(Object.entries(initial));
  return {
    states,
    get: (jobId) => states.get(jobId) as never,
    set: (jobId, state) => void states.set(jobId, state),
  };
}

function signed(body: string, timestampMs = NOW) {
  return { body, timestampMs, signature: signWebhook(SECRET, timestampMs, body) };
}

describe('webhook signature verification', () => {
  it('rejects a tampered body, a wrong signature, and a stale timestamp', () => {
    const body = '{"id":"e1","jobId":"j1","to":"dispatched"}';
    const base = { secret: SECRET, nowMs: NOW };
    const good = signed(body);

    expect(verifyWebhookSignature({ ...base, ...good, body: body + ' ' })).toEqual({
      ok: false,
      reason: 'bad_signature',
    });
    expect(verifyWebhookSignature({ ...base, ...good, signature: 'ab' })).toEqual({
      ok: false,
      reason: 'bad_signature',
    });
    expect(
      verifyWebhookSignature({ ...base, ...signed(body, NOW - 10 * 60_000) }),
    ).toEqual({ ok: false, reason: 'stale_timestamp' });
    expect(verifyWebhookSignature({ ...base, ...good })).toEqual({ ok: true });
  });

  it('fails closed on a NaN timestamp and on a signature with trailing junk', () => {
    const body = '{"id":"e1","jobId":"j1","to":"dispatched"}';
    const base = { secret: SECRET, nowMs: NOW, body };
    const good = signed(body);

    expect(verifyWebhookSignature({ ...base, signature: good.signature, timestampMs: NaN })).toEqual({
      ok: false,
      reason: 'stale_timestamp',
    });
    expect(
      verifyWebhookSignature({ ...base, timestampMs: NOW, signature: good.signature + 'zz' }),
    ).toEqual({ ok: false, reason: 'bad_signature' });
  });
});

describe('webhook receiver', () => {
  it('produces one state transition when the same webhook is replayed', async () => {
    const store = memoryStore({ j1: 'reserved' });
    const receiver = createWebhookReceiver({ secret: SECRET, store, nowMs: () => NOW });
    const body = '{"id":"evt-1","jobId":"j1","to":"dispatched"}';

    const first = await receiver.receive(signed(body));
    const replay = await receiver.receive(signed(body));

    expect(first).toEqual({ status: 'applied', from: 'reserved', to: 'dispatched' });
    expect(replay).toEqual({ status: 'duplicate' });
    expect(store.states.get('j1')).toBe('dispatched');
  });

  it('rejects an illegal transition without changing state or marking the event seen', async () => {
    const store = memoryStore({ j1: 'dispatched' });
    const receiver = createWebhookReceiver({ secret: SECRET, store, nowMs: () => NOW });
    const body = '{"id":"evt-2","jobId":"j1","to":"reserved"}';

    expect(await receiver.receive(signed(body))).toEqual({
      status: 'rejected',
      reason: 'illegal_transition',
    });
    expect(store.states.get('j1')).toBe('dispatched');
  });
});

describe('work queue', () => {
  it('dead-letters a poisoned message after the redelivery limit and alerts once', async () => {
    const alert = vi.fn();
    const queue = createInMemoryQueue<string>({ maxReceives: 3, onDeadLetter: alert });
    queue.enqueue('poison', 'bad');
    queue.enqueue('good', 'ok');
    const handled: string[] = [];

    await drainQueue(queue, async (message) => {
      if (message.payload === 'bad') throw new TypeError('secret detail');
      handled.push(message.id);
    });

    expect(handled).toEqual(['good']);
    expect(queue.deadLetters()).toHaveLength(1);
    expect(queue.deadLetters()[0]?.reason).toBe('handler_error:TypeError');
    expect(queue.deadLetters()[0]?.message.receiveCount).toBe(3);
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('keeps draining when the dead-letter alert sink throws', async () => {
    const queue = createInMemoryQueue<string>({
      maxReceives: 1,
      onDeadLetter: () => {
        throw new Error('alert sink down');
      },
    });
    queue.enqueue('a', 'x');
    queue.enqueue('b', 'y');
    const seen: string[] = [];

    await expect(
      drainQueue(queue, async (message) => {
        seen.push(message.id);
        throw new Error('boom');
      }),
    ).resolves.not.toThrow();
    expect(seen).toEqual(['a', 'b']);
    expect(queue.deadLetters()).toHaveLength(2);
  });
});
