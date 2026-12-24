// Router admin controls (EP-1118, guide section 11 and 8). Changing how generation is routed (provider weights, eligibility, fallback
// order) changes what customers receive, so every change is recorded with who made it, why, and the benchmark evidence it rests
// on. A weight change without benchmark evidence is refused, and the previous configuration can be restored from the record.

export interface RouterConfig {
  version: number;
  weights: Readonly<Record<string, number>>; // model key -> weight, 0 to 100
}

export interface RouterChange {
  at: string;
  by: string;
  reason: string;
  benchmarkRef: string;
  from: RouterConfig;
  to: RouterConfig;
}

export function weightsValid(weights: Readonly<Record<string, number>>): string[] {
  const problems: string[] = [];
  for (const [key, weight] of Object.entries(weights)) {
    if (!Number.isFinite(weight) || weight < 0 || weight > 100) problems.push(`weight for ${key} must be between 0 and 100`);
  }
  if (Object.values(weights).every((w) => w === 0)) problems.push('at least one model needs a non-zero weight');
  return problems;
}

export function changeRouter(current: RouterConfig, weights: Readonly<Record<string, number>>, change: { at: string; by: string; reason: string; benchmarkRef: string }): { config: RouterConfig; record: RouterChange } {
  if (change.benchmarkRef.trim() === '') throw new Error('a router change needs a benchmark reference');
  if (change.reason.trim() === '') throw new Error('a router change needs a reason');
  const problems = weightsValid(weights);
  if (problems.length > 0) throw new Error(problems.join('; '));
  const next: RouterConfig = { version: current.version + 1, weights: { ...weights } };
  return { config: next, record: { ...change, from: current, to: next } };
}

// Restores the configuration a recorded change replaced. The restore is itself a new version, so history is never rewritten.
export function restoreFrom(record: RouterChange): RouterConfig {
  return { version: record.to.version + 1, weights: { ...record.from.weights } };
}
