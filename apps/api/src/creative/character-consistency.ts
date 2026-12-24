// Character consistency evaluation (EP-0613). A generated image passes when its average similarity to the approved reference images
// reaches the threshold. It is never scored without references, and vectors of different sizes are refused rather than compared.
// Vectors come from an embedder the caller supplies; no provider is called here.

export type ConsistencyResult =
  | { ok: true; score: number; passed: boolean }
  | { ok: false; reason: 'no_references' | 'dimension_mismatch' | 'bad_threshold' };

export function evaluateConsistency(candidate: readonly number[], references: ReadonlyArray<readonly number[]>, threshold: number): ConsistencyResult {
  if (!(threshold > 0 && threshold <= 1)) return { ok: false, reason: 'bad_threshold' };
  if (references.length === 0) return { ok: false, reason: 'no_references' };
  if (references.some((r) => r.length !== candidate.length)) return { ok: false, reason: 'dimension_mismatch' };
  const score = references.reduce((sum, r) => sum + cosine(candidate, r), 0) / references.length;
  return { ok: true, score, passed: score >= threshold };
}

function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}
