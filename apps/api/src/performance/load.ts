// Load and resilience harness (EP-1204, guide section 13). Runs an operation many times at a set concurrency, records each latency and
// each failure, and reports percentiles. The harness is the measuring tool; the operation under test is supplied by the caller, and
// its results are compared with the performance budgets (EP-1304). A harness run against a fake operation proves the harness, not the
// product; the product run needs a deployed target.

export interface LoadRun {
  total: number;
  concurrency: number;
  operation: (index: number) => Promise<void>;
  now: () => number; // injected clock in milliseconds, so tests are deterministic
}

export interface LoadReport {
  completed: number;
  failed: number;
  p50Ms: number;
  p95Ms: number;
  errorRate: number;
}

export function percentileOf(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) throw new RangeError('no samples');
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]!;
}

export async function runLoad(run: LoadRun): Promise<LoadReport> {
  if (!Number.isInteger(run.total) || run.total < 1) throw new RangeError('total must be a positive integer');
  if (!Number.isInteger(run.concurrency) || run.concurrency < 1) throw new RangeError('concurrency must be a positive integer');
  const latencies: number[] = [];
  let failed = 0;
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < run.total) {
      const index = next;
      next += 1;
      const started = run.now();
      try {
        await run.operation(index);
      } catch {
        failed += 1;
      }
      latencies.push(run.now() - started);
    }
  };
  await Promise.all(Array.from({ length: Math.min(run.concurrency, run.total) }, () => worker()));
  const sorted = [...latencies].sort((a, b) => a - b);
  return {
    completed: run.total - failed,
    failed,
    p50Ms: percentileOf(sorted, 0.5),
    p95Ms: percentileOf(sorted, 0.95),
    errorRate: failed / run.total,
  };
}
