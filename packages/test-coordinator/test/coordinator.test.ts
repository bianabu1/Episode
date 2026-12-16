import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { allocatePort, createLeaseStore, probePort } from '../src/index.ts';

const WORKER = join(import.meta.dirname, '..', 'src', 'worker.ts');
const EVIDENCE_DIR = join(import.meta.dirname, '..', '..', '..', 'docs', 'evidence');
const TTL_MS = 1500;

function startWorker(leaseDir: string, workerId: string, runId: string) {
  const child = spawn(process.execPath, [WORKER, leaseDir, workerId, runId, String(TTL_MS)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const ready = new Promise<{ port: number }>((resolve, reject) => {
    let buffer = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      const line = buffer.split('\n').find((entry) => entry.includes('"event":"ready"'));
      if (line) resolve(JSON.parse(line) as { port: number });
    });
    child.once('exit', (code) => reject(new Error(`worker ${workerId} exited early with ${code}`)));
  });
  return { child, ready };
}

async function fetchJson(port: number): Promise<{ workerId: string; port: number }> {
  const response = await fetch(`http://127.0.0.1:${port}/`);
  return (await response.json()) as { workerId: string; port: number };
}

function stop(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    child.once('exit', () => resolve());
    child.kill('SIGKILL');
  });
}

describe('port coordinator', () => {
  let leaseDir: string;
  const children: ChildProcess[] = [];

  beforeEach(async () => {
    leaseDir = await mkdtemp(join(tmpdir(), 'episode-leases-'));
  });

  afterEach(async () => {
    await Promise.all(children.splice(0).map(stop));
    await rm(leaseDir, { recursive: true, force: true });
  });

  it('never hands the same port to two live claims', async () => {
    const store = createLeaseStore({ dir: leaseDir, ttlMs: 5000 });
    const first = await allocatePort(store, 'worker-a', 'run-1');
    const second = await allocatePort(store, 'worker-b', 'run-1');
    expect(second.port).not.toBe(first.port);
    expect(await store.tryClaim(first.port, 'worker-c', 'run-1')).toBeUndefined();
  });

  it('reaps a lease whose heartbeat has expired and frees the port', async () => {
    let clock = 1_000;
    const store = createLeaseStore({ dir: leaseDir, ttlMs: 100, now: () => clock });
    const port = await probePort();
    const lease = await store.tryClaim(port, 'worker-a', 'run-1');
    expect(lease).toBeDefined();
    clock += 500;
    expect(await store.reapStale()).toBe(1);
    expect(await store.tryClaim(port, 'worker-b', 'run-2')).toBeDefined();
  });

  it('runs two workers in parallel and recovers the port of a killed worker', async () => {
    const started = Date.now();
    const a = startWorker(leaseDir, 'worker-a', 'run-demo');
    const b = startWorker(leaseDir, 'worker-b', 'run-demo');
    children.push(a.child, b.child);

    const [readyA, readyB] = await Promise.all([a.ready, b.ready]);
    expect(readyA.port).not.toBe(readyB.port);

    const [respA, respB] = await Promise.all([fetchJson(readyA.port), fetchJson(readyB.port)]);
    expect(respA.workerId).toBe('worker-a');
    expect(respB.workerId).toBe('worker-b');

    const store = createLeaseStore({ dir: leaseDir, ttlMs: TTL_MS });
    const activeBefore = await store.activeLeases();
    expect(activeBefore.map((lease) => lease.workerId).sort()).toEqual(['worker-a', 'worker-b']);

    await stop(a.child);
    const killedAt = Date.now();
    await new Promise((resolve) => setTimeout(resolve, TTL_MS + 500));
    const reaped = await store.reapStale();
    const recoveredInMs = Date.now() - killedAt;
    const activeAfter = await store.activeLeases();

    expect(reaped).toBe(1);
    expect(activeAfter.map((lease) => lease.workerId)).toEqual(['worker-b']);
    expect(recoveredInMs).toBeLessThanOrEqual(TTL_MS + 1000);

    await mkdir(EVIDENCE_DIR, { recursive: true });
    await writeFile(
      join(EVIDENCE_DIR, 'ep-0108-parallel-workers.json'),
      `${JSON.stringify(
        {
          test: 'port coordinator parallel workers',
          ttlMs: TTL_MS,
          workers: [
            { workerId: 'worker-a', port: readyA.port, servedRequest: respA },
            { workerId: 'worker-b', port: readyB.port, servedRequest: respB },
          ],
          killedWorker: 'worker-a',
          reapedLeases: reaped,
          activeLeasesAfterKill: activeAfter.map((lease) => lease.workerId),
          recoveryWindowMs: recoveredInMs,
          totalRunMs: Date.now() - started,
          recordedAt: new Date().toISOString(),
        },
        null,
        2,
      )}\n`,
    );
  }, 30_000);
});
