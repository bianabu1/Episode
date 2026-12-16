import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLeaseStore, type Lease } from '../src/index.ts';

describe('lease store edge cases', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'episode-lease-unit-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('renews the heartbeat and extends expiry for the lease holder', async () => {
    let clock = 0;
    const store = createLeaseStore({ dir, ttlMs: 100, now: () => clock });
    const lease = (await store.tryClaim(40001, 'worker-a', 'run-1')) as Lease;
    clock = 60;
    const renewed = await store.heartbeat(lease);
    expect(renewed.expiresAt).toBe(160);
    expect(await store.activeLeases()).toHaveLength(1);
  });

  it('refuses a heartbeat once another run has taken over the port', async () => {
    let clock = 0;
    const store = createLeaseStore({ dir, ttlMs: 100, now: () => clock });
    const original = (await store.tryClaim(40002, 'worker-a', 'run-1')) as Lease;
    clock = 500;
    await store.reapStale();
    await store.tryClaim(40002, 'worker-b', 'run-2');
    await expect(store.heartbeat(original)).rejects.toThrow(/no longer held/);
  });

  it('release is a no-op for a lease it does not hold', async () => {
    const store = createLeaseStore({ dir, ttlMs: 5000 });
    const owned = (await store.tryClaim(40003, 'worker-a', 'run-1')) as Lease;
    await store.release({ ...owned, workerId: 'intruder' });
    expect(await store.readLease(40003)).toBeDefined();
    await store.release(owned);
    expect(await store.readLease(40003)).toBeUndefined();
  });

  it('treats an unreadable lease file as absent and reaps it', async () => {
    const { writeFile } = await import('node:fs/promises');
    await writeFile(join(dir, '40004.lease.json'), '{not json');
    const store = createLeaseStore({ dir, ttlMs: 5000 });
    expect(await store.reapStale()).toBe(1);
  });
});
