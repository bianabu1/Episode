import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

export interface Lease {
  workerId: string;
  runId: string;
  port: number;
  heartbeatAt: number;
  expiresAt: number;
}

export interface LeaseStoreOptions {
  dir: string;
  ttlMs?: number;
  now?: () => number;
}

const LEASE_SUFFIX = '.lease.json';
const DEFAULT_TTL_MS = 15_000;

export function createLeaseStore(options: LeaseStoreOptions) {
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const dir = options.dir;

  const fileFor = (port: number) => join(dir, `${port}${LEASE_SUFFIX}`);

  async function readLease(port: number): Promise<Lease | undefined> {
    try {
      return JSON.parse(await readFile(fileFor(port), 'utf8')) as Lease;
    } catch {
      return undefined;
    }
  }

  const isLive = (lease: Lease): boolean => lease.expiresAt > now();

  /** Removes leases whose heartbeat expired, so a killed worker frees its port within the TTL. */
  async function reapStale(): Promise<number> {
    await mkdir(dir, { recursive: true });
    let reaped = 0;
    for (const entry of await readdir(dir)) {
      if (!entry.endsWith(LEASE_SUFFIX)) continue;
      const port = Number(entry.slice(0, -LEASE_SUFFIX.length));
      const lease = await readLease(port);
      if (!lease || !isLive(lease)) {
        await unlink(fileFor(port)).catch(() => undefined);
        reaped += 1;
      }
    }
    return reaped;
  }

  /**
   * Claims an exclusive lease on a port. The file record is not enough by itself:
   * the caller must also bind the port (see allocatePort) before using it.
   */
  async function tryClaim(port: number, workerId: string, runId: string): Promise<Lease | undefined> {
    await mkdir(dir, { recursive: true });
    const existing = await readLease(port);
    if (existing && isLive(existing)) return undefined;
    if (existing) await unlink(fileFor(port)).catch(() => undefined);

    const current = now();
    const lease: Lease = {
      workerId,
      runId,
      port,
      heartbeatAt: current,
      expiresAt: current + ttlMs,
    };
    try {
      await writeFile(fileFor(port), JSON.stringify(lease), { flag: 'wx' });
    } catch {
      return undefined;
    }
    return lease;
  }

  async function heartbeat(lease: Lease): Promise<Lease> {
    const current = await readLease(lease.port);
    if (!current || current.workerId !== lease.workerId || current.runId !== lease.runId) {
      throw new Error(`Lease on port ${lease.port} is no longer held by ${lease.workerId}`);
    }
    const renewed: Lease = { ...current, heartbeatAt: now(), expiresAt: now() + ttlMs };
    const tmp = `${fileFor(lease.port)}.${randomUUID()}.tmp`;
    await writeFile(tmp, JSON.stringify(renewed));
    await rename(tmp, fileFor(lease.port));
    return renewed;
  }

  async function release(lease: Lease): Promise<void> {
    const current = await readLease(lease.port);
    if (current?.workerId === lease.workerId && current.runId === lease.runId) {
      await unlink(fileFor(lease.port)).catch(() => undefined);
    }
  }

  async function activeLeases(): Promise<Lease[]> {
    await mkdir(dir, { recursive: true });
    const leases: Lease[] = [];
    for (const entry of await readdir(dir)) {
      if (!entry.endsWith(LEASE_SUFFIX)) continue;
      const lease = await readLease(Number(entry.slice(0, -LEASE_SUFFIX.length)));
      if (lease && isLive(lease)) leases.push(lease);
    }
    return leases;
  }

  return { reapStale, tryClaim, heartbeat, release, activeLeases, readLease, ttlMs };
}

export type LeaseStore = ReturnType<typeof createLeaseStore>;
