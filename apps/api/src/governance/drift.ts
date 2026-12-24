// Drift reconciliation (EP-1212, guide section 12). A nightly comparison finds statuses that the evidence does not support. A
// status of completed or in_review with no linked evidence is downgraded to in_progress, and the mismatch is reported to an
// owner. Statuses that disagree between the ledger and the status registry are also reported, not silently fixed.

export interface LedgerTask {
  id: string;
  status: string;
  evidence: string | null;
  owner: string;
}

export interface Drift {
  taskId: string;
  owner: string;
  kind: 'unbacked_status' | 'registry_mismatch';
  detail: string;
}

export function reconcileLedger(
  tasks: readonly LedgerTask[],
  registry: ReadonlyMap<string, string>,
): { downgraded: Array<{ taskId: string; from: string; to: 'in_progress' }>; drift: Drift[] } {
  const downgraded: Array<{ taskId: string; from: string; to: 'in_progress' }> = [];
  const drift: Drift[] = [];
  for (const task of tasks) {
    const backed = task.evidence !== null && task.evidence.trim() !== '';
    if ((task.status === 'completed' || task.status === 'in_review') && !backed) {
      downgraded.push({ taskId: task.id, from: task.status, to: 'in_progress' });
      drift.push({ taskId: task.id, owner: task.owner, kind: 'unbacked_status', detail: `${task.status} with no linked evidence; downgraded to in_progress` });
    }
    const registered = registry.get(task.id);
    if (registered !== undefined && registered !== task.status) {
      drift.push({ taskId: task.id, owner: task.owner, kind: 'registry_mismatch', detail: `ledger says ${task.status}, registry says ${registered}` });
    }
  }
  return { downgraded, drift };
}
