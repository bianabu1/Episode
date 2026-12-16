import { createServer, type Server } from 'node:http';
import { allocatePort, createLeaseStore } from './index.ts';

// Child-process entry point: claims a leased port, serves on it, and heartbeats until killed.
// Usage: node worker.ts <leaseDir> <workerId> <runId> <ttlMs>
const [leaseDir, workerId, runId, ttlArg] = process.argv.slice(2);
if (!leaseDir || !workerId || !runId || !ttlArg) {
  throw new Error('Usage: worker.ts <leaseDir> <workerId> <runId> <ttlMs>');
}

const store = createLeaseStore({ dir: leaseDir, ttlMs: Number(ttlArg) });
const lease = await allocatePort(store, workerId, runId);

const server: Server = createServer((_req, res) => {
  res.end(JSON.stringify({ workerId, port: lease.port }));
});

await new Promise<void>((resolve, reject) => {
  server.once('error', reject);
  server.listen(lease.port, '127.0.0.1', () => resolve());
});

let current = lease;
const interval = setInterval(() => {
  store.heartbeat(current).then((renewed) => {
    current = renewed;
  }).catch(() => {
    // Lease was lost; stop heartbeating and let the process exit.
    clearInterval(interval);
    server.close();
  });
}, Math.max(50, Math.floor(Number(ttlArg) / 3)));

process.stdout.write(`${JSON.stringify({ event: 'ready', workerId, port: lease.port })}\n`);

const shutdown = () => {
  clearInterval(interval);
  store.release(current).finally(() => {
    server.close(() => process.exit(0));
  });
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
