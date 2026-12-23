import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { createPostgresEventClaims } from '../src/providers/webhook-event-claims.ts';
import {
  createWebhookReceiver,
  signWebhook,
  type JobStateStore,
} from '../src/providers/webhooks.ts';

const SECRET = 'test-secret';
const NOW = 1_800_000_000_000;

function sharedStore(initial: Record<string, string>): JobStateStore & { states: Map<string, string> } {
  const states = new Map<string, string>(Object.entries(initial));
  return {
    states,
    get: (jobId) => states.get(jobId) as never,
    set: (jobId, state) => void states.set(jobId, state),
  };
}

function signed(body: string) {
  return { body, timestampMs: NOW, signature: signWebhook(SECRET, NOW, body) };
}

describe('durable webhook event claims', () => {
  let db: PGlite;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
  });

  it('applies a replayed event once when the replay reaches a second instance', async () => {
    const store = sharedStore({ j1: 'reserved' });
    const instanceA = createWebhookReceiver({
      secret: SECRET,
      store,
      nowMs: () => NOW,
      claims: createPostgresEventClaims(db),
    });
    const instanceB = createWebhookReceiver({
      secret: SECRET,
      store,
      nowMs: () => NOW,
      claims: createPostgresEventClaims(db),
    });
    const body = '{"id":"evt-9","jobId":"j1","to":"dispatched"}';

    expect(await instanceA.receive(signed(body))).toEqual({
      status: 'applied',
      from: 'reserved',
      to: 'dispatched',
    });
    expect(await instanceB.receive(signed(body))).toEqual({ status: 'duplicate' });
    expect(store.states.get('j1')).toBe('dispatched');
  });

  it('frees the claim after an unknown-job rejection so a later delivery applies', async () => {
    const store = sharedStore({});
    const receiver = createWebhookReceiver({
      secret: SECRET,
      store,
      nowMs: () => NOW,
      claims: createPostgresEventClaims(db),
    });
    const body = '{"id":"evt-10","jobId":"j2","to":"dispatched"}';

    expect(await receiver.receive(signed(body))).toEqual({ status: 'rejected', reason: 'unknown_job' });

    store.states.set('j2', 'reserved');
    expect(await receiver.receive(signed(body))).toEqual({
      status: 'applied',
      from: 'reserved',
      to: 'dispatched',
    });
  });

  it('does not let a release for one job free a claim held by another job', async () => {
    const claims = createPostgresEventClaims(db);

    expect(await claims.claim('evt-11', 'j3')).toBe(true);
    await claims.release('evt-11', 'j4');
    expect(await claims.claim('evt-11', 'j3')).toBe(false);
  });
});
