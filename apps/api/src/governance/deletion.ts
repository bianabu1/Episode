// Privacy and retention verification (EP-1211, guide section 12). A deletion request is verified across every store that may hold
// the subject's data: database, object storage, search, vector indexes, caches, logs and backups. Each store is sampled and the
// result is recorded as evidence. A request is complete only when every store shows no remaining data, or when a backup is
// recorded with the date it expires under the retention policy.

export interface StoreSample {
  store: string;
  remaining: number; // records or objects still found for the subject
  kind: 'live' | 'backup';
  backupExpiresOn?: string; // ISO date, required for backups that still hold data
}

export interface DeletionEvidence {
  subjectId: string;
  store: string;
  remaining: number;
  kind: 'live' | 'backup';
  backupExpiresOn: string | null;
}

export function verifyDeletion(subjectId: string, samples: readonly StoreSample[]): {
  complete: boolean;
  evidence: DeletionEvidence[];
  open: string[];
} {
  const evidence: DeletionEvidence[] = samples.map((s) => ({
    subjectId,
    store: s.store,
    remaining: s.remaining,
    kind: s.kind,
    backupExpiresOn: s.kind === 'backup' ? s.backupExpiresOn ?? null : null,
  }));
  const open = samples
    .filter((s) => s.remaining > 0 && !(s.kind === 'backup' && s.backupExpiresOn))
    .map((s) => `${s.store} still holds data`);
  return { complete: open.length === 0, evidence, open };
}
