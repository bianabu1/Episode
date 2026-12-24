import { describe, expect, it } from 'vitest';
import { reconcileLedger } from '../src/governance/drift.ts';
import { verifyDeletion } from '../src/governance/deletion.ts';
import { advanceIncident, openIncident, recordReview } from '../src/governance/incidents.ts';

// EP-1212: a seeded unbacked status is downgraded and reported to its owner; EP-1211: a deletion is verified in every store with
// evidence; EP-1213: an incident can't close without a review, and a drill is marked as one.

describe('drift reconciliation (EP-1212)', () => {
  it('downgrades a completed task with no evidence and reports it to the owner', () => {
    const result = reconcileLedger(
      [
        { id: 'EP-0100', status: 'completed', evidence: null, owner: 'dana' },
        { id: 'EP-0101', status: 'completed', evidence: 'docs/evidence/x.md', owner: 'dana' },
      ],
      new Map(),
    );
    expect(result.downgraded).toEqual([{ taskId: 'EP-0100', from: 'completed', to: 'in_progress' }]);
    expect(result.drift).toEqual([
      { taskId: 'EP-0100', owner: 'dana', kind: 'unbacked_status', detail: 'completed with no linked evidence; downgraded to in_progress' },
    ]);
  });

  it('reports a status that disagrees with the registry, without silently changing either', () => {
    const result = reconcileLedger([{ id: 'EP-0200', status: 'in_progress', evidence: null, owner: 'sam' }], new Map([['EP-0200', 'blocked']]));
    expect(result.downgraded).toEqual([]);
    expect(result.drift).toEqual([{ taskId: 'EP-0200', owner: 'sam', kind: 'registry_mismatch', detail: 'ledger says in_progress, registry says blocked' }]);
  });
});

describe('privacy and retention verification (EP-1211)', () => {
  it('is complete only when every store shows no data, with evidence for each store', () => {
    const verified = verifyDeletion('subject-1', [
      { store: 'database', remaining: 0, kind: 'live' },
      { store: 'object storage', remaining: 0, kind: 'live' },
      { store: 'search', remaining: 0, kind: 'live' },
    ]);
    expect(verified.complete).toBe(true);
    expect(verified.evidence).toHaveLength(3);
  });

  it('stays open while a live store still holds data, and accepts a backup only with its expiry date', () => {
    const open = verifyDeletion('subject-1', [
      { store: 'database', remaining: 0, kind: 'live' },
      { store: 'vector index', remaining: 2, kind: 'live' },
    ]);
    expect(open).toMatchObject({ complete: false, open: ['vector index still holds data'] });

    const backupWithDate = verifyDeletion('subject-1', [{ store: 'backups', remaining: 4, kind: 'backup', backupExpiresOn: '2026-08-01' }]);
    expect(backupWithDate.complete).toBe(true);
    expect(backupWithDate.evidence[0]!.backupExpiresOn).toBe('2026-08-01');
    expect(verifyDeletion('subject-1', [{ store: 'backups', remaining: 4, kind: 'backup' }]).complete).toBe(false);
  });
});

describe('incident process and drills (EP-1213)', () => {
  it('walks the stages in order and cannot close without a recorded review', () => {
    let incident = openIncident('inc-1', false, '2026-06-01T10:00:00Z');
    incident = advanceIncident(incident, 'triaged', '2026-06-01T10:05:00Z', 'on call');
    expect(() => advanceIncident(incident, 'resolved', '2026-06-01T11:00:00Z', 'skipped')).toThrow(/cannot move from triaged to resolved/);
    incident = advanceIncident(incident, 'mitigating', '2026-06-01T10:10:00Z', 'rollback');
    incident = advanceIncident(incident, 'resolved', '2026-06-01T10:30:00Z', 'rolled back');
    incident = advanceIncident(incident, 'reviewed', '2026-06-02T10:00:00Z', 'review held');
    expect(() => advanceIncident(incident, 'closed', '2026-06-02T11:00:00Z', 'closing')).toThrow(/post-incident review/);
  });

  it('closes after a review is recorded, and marks a drill as a drill on the timeline', () => {
    let drill = openIncident('drill-1', true, '2026-06-01T10:00:00Z');
    expect(drill.timeline[0]!.note).toBe('drill started');
    drill = recordReview(drill, '2026-06-01T10:20:00Z', 'pager reached on time');
    drill = advanceIncident(drill, 'triaged', '2026-06-01T10:05:00Z', 'drill');
    drill = advanceIncident(drill, 'mitigating', '2026-06-01T10:06:00Z', 'drill');
    drill = advanceIncident(drill, 'resolved', '2026-06-01T10:07:00Z', 'drill');
    drill = advanceIncident(drill, 'reviewed', '2026-06-01T10:08:00Z', 'drill');
    expect(advanceIncident(drill, 'closed', '2026-06-01T10:09:00Z', 'drill').stage).toBe('closed');
  });
});
