import { describe, expect, it } from 'vitest';
import { type InsightRecord, validateInsight } from '../src/insights/data-model.ts';
import { ciEvidenceFor, pullRequestEvidence } from '../src/governance/ci-evidence.ts';
import { adrProblems, infrastructureCostView } from '../src/governance/adr-cost.ts';

// EP-1001, EP-1106, EP-1108: insights need their sources and refuse identifiable notes; CI evidence counts only for the exact
// commit; an ADR without its sections is reported; costs are shown by line.

const commit = 'a1b2c3d4e5f6a7b8c9d0';

describe('insight data model (EP-1001)', () => {
  const good: InsightRecord = { kind: 'usage', tenantId: 'org-1', sourceEvents: ['job.completed'], fields: { period: '2026-06', jobs: 12 }, note: '' };

  it('accepts an insight built from its declared sources and fields', () => {
    expect(validateInsight(good)).toEqual([]);
  });

  it('refuses an insight with no source, a source it may not use, or a missing field', () => {
    expect(validateInsight({ ...good, sourceEvents: [] })).toEqual(['an insight needs at least one source event']);
    expect(validateInsight({ ...good, sourceEvents: ['login.succeeded'] })).toEqual(['login.succeeded is not a source for usage']);
    expect(validateInsight({ ...good, fields: { period: '2026-06' } })).toEqual(['missing field jobs']);
  });

  it('refuses a note that contains an identifiable address', () => {
    expect(validateInsight({ ...good, note: 'owner is jane@example.com' })).toEqual(['note contains identifiable content and is not stored']);
  });
});

describe('CI, PR and build evidence (EP-1106)', () => {
  const mappings = [
    { checkName: 'unit', kind: 'build' as const },
    { checkName: 'security-scan', kind: 'scan' as const },
  ];

  it('counts a check only for the exact commit, and a failure as a failure', () => {
    const result = ciEvidenceFor(
      commit,
      [
        { name: 'unit', headSha: commit, conclusion: 'success', completedAt: '2026-06-01T10:00:00Z' },
        { name: 'security-scan', headSha: 'ffff0000ffff', conclusion: 'success', completedAt: '2026-06-01T10:00:00Z' },
      ],
      mappings,
    );
    expect(result.evidence).toEqual([{ kind: 'build', ref: 'unit@a1b2c3d4e5f6', passed: true }]);
    expect(result.missing).toEqual(['security-scan']);
  });

  it('records a failed conclusion as not passed, and an unfinished run as missing', () => {
    const result = ciEvidenceFor(
      commit,
      [
        { name: 'unit', headSha: commit, conclusion: 'failure', completedAt: '2026-06-01T10:00:00Z' },
        { name: 'security-scan', headSha: commit, conclusion: null, completedAt: null },
      ],
      mappings,
    );
    expect(result.evidence).toEqual([{ kind: 'build', ref: 'unit@a1b2c3d4e5f6', passed: false }]);
    expect(result.missing).toEqual(['security-scan']);
  });

  it('counts a review only when one is approved, and a merge only when it happened', () => {
    expect(pullRequestEvidence({ commit, approvedReviews: 0, mergedInto: null }).map((e) => e.passed)).toEqual([false, false]);
    expect(pullRequestEvidence({ commit, approvedReviews: 1, mergedInto: 'main' }).map((e) => e.passed)).toEqual([true, true]);
  });
});

describe('ADR and infrastructure cost checks (EP-1108)', () => {
  it('reports each missing ADR section by name', () => {
    const adr = '# ADR 0001\n\n## Status\nAccepted\n\n## Context\nWhy.\n';
    expect(adrProblems(adr)).toEqual(['missing section: Decision', 'missing section: Consequences']);
    expect(adrProblems(`${adr}\n## Decision\nWhat.\n\n## Consequences\nEffects.\n`)).toEqual([]);
  });

  it('shows cost lines by component with the total, and refuses a fractional cent', () => {
    const view = infrastructureCostView([
      { component: 'database', monthlyCents: 12_000 },
      { component: 'storage', monthlyCents: 3_000 },
    ]);
    expect(view).toEqual({
      total: 15_000,
      lines: [
        { component: 'database', monthlyCents: 12_000 },
        { component: 'storage', monthlyCents: 3_000 },
      ],
    });
    expect(() => infrastructureCostView([{ component: 'x', monthlyCents: 1.5 }])).toThrow(/whole, non-negative/);
  });
});
