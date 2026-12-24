// Backup, restore and disaster recovery (EP-1205, guide section 12). A backup is accepted only when its manifest matches the
// data it describes: every file's digest is recomputed and compared. A restore is verified by the same comparison after it
// runs. Recovery time and recovery point are measured against the targets, and a missed target is reported.

import { createHash } from 'node:crypto';

export interface ManifestEntry {
  path: string;
  sha256: string;
  bytes: number;
}

export interface BackupManifest {
  backupId: string;
  takenAt: string; // ISO timestamp
  entries: readonly ManifestEntry[];
}

export function digestOf(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

export function buildManifest(backupId: string, takenAt: string, files: ReadonlyMap<string, Buffer>): BackupManifest {
  const entries = [...files.entries()]
    .map(([path, content]) => ({ path, sha256: digestOf(content), bytes: content.length }))
    .sort((a, b) => a.path.localeCompare(b.path));
  return { backupId, takenAt, entries };
}

// Compares restored or stored files against the manifest. Any missing, extra or altered file is reported.
export function verifyAgainstManifest(manifest: BackupManifest, files: ReadonlyMap<string, Buffer>): string[] {
  const problems: string[] = [];
  const expected = new Map(manifest.entries.map((e) => [e.path, e]));
  for (const entry of manifest.entries) {
    const content = files.get(entry.path);
    if (!content) problems.push(`missing ${entry.path}`);
    else if (digestOf(content) !== entry.sha256) problems.push(`altered ${entry.path}`);
  }
  for (const path of files.keys()) if (!expected.has(path)) problems.push(`unexpected ${path}`);
  return problems;
}

export interface RecoveryTargets {
  rtoMinutes: number; // recovery time objective
  rpoMinutes: number; // recovery point objective
}

export function checkRecoveryTargets(input: {
  failureAt: Date;
  restoredAt: Date;
  lastBackupAt: Date;
}, targets: RecoveryTargets): { rtoMet: boolean; rpoMet: boolean; downtimeMinutes: number; dataLossMinutes: number } {
  const downtimeMinutes = (input.restoredAt.getTime() - input.failureAt.getTime()) / 60_000;
  const dataLossMinutes = (input.failureAt.getTime() - input.lastBackupAt.getTime()) / 60_000;
  return {
    rtoMet: downtimeMinutes <= targets.rtoMinutes,
    rpoMet: dataLossMinutes <= targets.rpoMinutes,
    downtimeMinutes,
    dataLossMinutes,
  };
}
