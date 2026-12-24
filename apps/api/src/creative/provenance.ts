// Provenance and rights (EP-0607, guide section 17). Every generated asset stores where it came from: provider, model,
// a reference to the prompt (never the prompt text), parameters, cost and usage rights. Records are written once and
// are never changed, so any asset can be traced to the task and run that created it.

export interface UsageRights {
  licence: string;
  expiresAt: string | null; // ISO date, or null when the licence does not expire
  consentIds: readonly string[]; // consent records this asset depends on (EP-0612)
}

export interface ProvenanceRecord {
  assetId: string;
  taskId: string;
  runId: string;
  provider: string;
  model: string;
  promptRef: string; // must look like "prompt:<id>"; prompt text is stored elsewhere
  parameters: Readonly<Record<string, string | number | boolean>>;
  costUsdCents: number;
  rights: UsageRights;
}

export function provenanceProblems(record: ProvenanceRecord): string[] {
  const problems: string[] = [];
  for (const field of ['assetId', 'taskId', 'runId', 'provider', 'model', 'licence'] as const) {
    const value = field === 'licence' ? record.rights.licence : record[field];
    if (value.trim() === '') problems.push(`${field} is required`);
  }
  if (!/^prompt:[A-Za-z0-9_-]+$/.test(record.promptRef)) problems.push('promptRef must reference a stored prompt');
  if (!Number.isInteger(record.costUsdCents) || record.costUsdCents < 0) problems.push('cost must be a non-negative integer number of cents');
  return problems;
}

export interface ProvenanceStore {
  record(record: ProvenanceRecord): void;
  traceAsset(assetId: string): { taskId: string; runId: string } | null;
  assetsForTask(taskId: string): string[];
}

export function createProvenanceStore(): ProvenanceStore {
  const byAsset = new Map<string, ProvenanceRecord>();
  return {
    record(record) {
      const problems = provenanceProblems(record);
      if (problems.length > 0) throw new Error(`invalid provenance: ${problems.join('; ')}`);
      if (byAsset.has(record.assetId)) throw new Error(`provenance for ${record.assetId} is already recorded and cannot change`);
      byAsset.set(record.assetId, Object.freeze({ ...record }));
    },
    traceAsset(assetId) {
      const record = byAsset.get(assetId);
      return record ? { taskId: record.taskId, runId: record.runId } : null;
    },
    assetsForTask(taskId) {
      return [...byAsset.values()].filter((r) => r.taskId === taskId).map((r) => r.assetId);
    },
  };
}
