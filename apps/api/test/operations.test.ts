import { describe, expect, it } from 'vitest';
import { buildManifest, checkRecoveryTargets, verifyAgainstManifest } from '../src/operations/backup.ts';
import { burnRate, sloAlert } from '../src/operations/slo.ts';
import { evaluateRelease } from '../src/release/governance.ts';

// EP-1205: a backup is accepted only when it matches its manifest, and recovery is measured against targets.
// EP-1206: burn rates are computed from counted events; a fast burn pages and a slow burn opens a ticket.
// EP-1207: a release is blocked by a missing or failed check, by a missing approval, and by an agent approval.

describe('backup, restore and recovery (EP-1205)', () => {
  const files = new Map([
    ['db/dump.sql', Buffer.from('create table x;')],
    ['storage/index.json', Buffer.from('{"a":1}')],
  ]);
  const manifest = buildManifest('b-1', '2026-06-01T02:00:00Z', files);

  it('accepts a restore that matches the manifest exactly', () => {
    expect(verifyAgainstManifest(manifest, new Map(files))).toEqual([]);
  });

  it('reports an altered, missing or extra file', () => {
    const tampered = new Map(files);
    tampered.set('db/dump.sql', Buffer.from('drop table x;'));
    tampered.delete('storage/index.json');
    tampered.set('extra.txt', Buffer.from('x'));
    expect(verifyAgainstManifest(manifest, tampered)).toEqual(['altered db/dump.sql', 'missing storage/index.json', 'unexpected extra.txt']);
  });

  it('measures downtime and data loss against the recovery targets', () => {
    const result = checkRecoveryTargets(
      { failureAt: new Date('2026-06-01T10:00:00Z'), restoredAt: new Date('2026-06-01T10:50:00Z'), lastBackupAt: new Date('2026-06-01T09:40:00Z') },
      { rtoMinutes: 60, rpoMinutes: 15 },
    );
    expect(result).toEqual({ rtoMet: true, rpoMet: false, downtimeMinutes: 50, dataLossMinutes: 20 });
  });
});

describe('observability and on-call (EP-1206)', () => {
  it('computes burn rate from counted events, and is null with no traffic', () => {
    expect(burnRate({ good: 990, bad: 10 }, 0.99)).toBeCloseTo(1, 10);
    expect(burnRate({ good: 0, bad: 0 }, 0.99)).toBeNull();
  });

  it('pages only when the short and long windows both burn fast, and opens a ticket for a slow sustained burn', () => {
    const fast = { good: 800, bad: 200 };
    expect(sloAlert({ short: fast, long: fast, objective: 0.999 }).alert).toBe('page');
    expect(sloAlert({ short: { good: 999, bad: 1 }, long: fast, objective: 0.999 }).alert).toBe('ticket');
    expect(sloAlert({ short: { good: 10_000, bad: 0 }, long: { good: 10_000, bad: 0 }, objective: 0.999 }).alert).toBe('none');
  });
});

describe('release governance (EP-1207)', () => {
  const checks = [
    { name: 'unit', commit: 'abc', passed: true },
    { name: 'security-scan', commit: 'abc', passed: false },
  ];
  const base = { commit: 'abc', requiredChecks: ['unit', 'security-scan'], checks, approvedBy: 'owner', approverIsAgent: false };

  it('blocks a release when a required check failed, naming the check', () => {
    expect(evaluateRelease(base)).toEqual({ releasable: false, blockers: ['security-scan failed for abc'] });
  });

  it('treats a missing check result as failing, and a check for another commit as missing', () => {
    expect(evaluateRelease({ ...base, checks: [{ name: 'unit', commit: 'zzz', passed: true }, { name: 'security-scan', commit: 'abc', passed: true }] }).blockers).toEqual([
      'unit has no result for abc',
    ]);
  });

  it('needs a human approver, and refuses an agent approver even when every check passed', () => {
    const passing = { ...base, checks: [{ name: 'unit', commit: 'abc', passed: true }, { name: 'security-scan', commit: 'abc', passed: true }] };
    expect(evaluateRelease({ ...passing, approvedBy: null })).toEqual({ releasable: false, blockers: ['no approval recorded'] });
    expect(evaluateRelease({ ...passing, approverIsAgent: true })).toEqual({ releasable: false, blockers: ['an agent cannot approve a release'] });
    expect(evaluateRelease(passing)).toEqual({ releasable: true, blockers: [] });
  });
});
