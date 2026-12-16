import { createServer } from 'node:net';
import type { Lease, LeaseStore } from './lease-store.ts';

export { createLeaseStore } from './lease-store.ts';
export type { Lease, LeaseStore } from './lease-store.ts';

const DEFAULT_ATTEMPTS = 10;

/** Asks the OS for a free port and confirms it can be bound. A file record alone never proves a port is free. */
export function probePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (address && typeof address === 'object') resolve(address.port);
        else reject(new Error('Could not determine probed port'));
      });
    });
  });
}

/**
 * Allocates a leased port for a worker. Each candidate must pass both the
 * lease claim and a bind check; if another worker wins the race, retry.
 */
export async function allocatePort(
  store: LeaseStore,
  workerId: string,
  runId: string,
  attempts = DEFAULT_ATTEMPTS,
): Promise<Lease> {
  await store.reapStale();
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const port = await probePort();
    const lease = await store.tryClaim(port, workerId, runId);
    if (lease) return lease;
  }
  throw new Error(`Could not allocate a leased port for ${workerId} after ${attempts} attempts`);
}
