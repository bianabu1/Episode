import { describe, expect, it } from 'vitest';
import { type SourceRef, type StrategyOutput, approveStrategyOutput, validateStrategyOutput } from '../src/creative/strategy-output.ts';

// EP-0601: claims are traceable to retrievable sources, assumptions are flagged, conflicts are resolved, and only the owner approves.

const sources = new Map<string, SourceRef>([
  ['s1', { id: 's1', url: 'https://example.com/report', retrievedAt: '2026-06-01T09:00:00Z' }],
  ['s2', { id: 's2', url: 'http://insecure.example.com/data', retrievedAt: '2026-06-01T09:00:00Z' }],
]);
const output = (overrides: Partial<StrategyOutput> = {}): StrategyOutput => ({
  outputId: 'market-1',
  kind: 'market_research',
  version: 1,
  claims: [
    { text: 'Short video share grew 20%', sourceIds: ['s1'], assumption: false },
    { text: 'Buyers prefer weekday posts', sourceIds: [], assumption: true },
  ],
  conflicts: [],
  ...overrides,
});

describe('strategy workflow outputs (EP-0601)', () => {
  it('passes an output whose claims cite retrievable sources and flag assumptions', () => {
    expect(validateStrategyOutput(output(), sources)).toEqual([]);
  });

  it('flags a claim with no source that is not marked as an assumption, and an unknown source', () => {
    const problems = validateStrategyOutput(
      output({ claims: [{ text: 'Unsourced', sourceIds: [], assumption: false }, { text: 'Bad ref', sourceIds: ['nope'], assumption: false }] }),
      sources,
    );
    expect(problems).toEqual(['claim 1 has no source and is not flagged as an assumption', 'claim 2 cites unknown source nope']);
  });

  it('refuses a source that is not retrievable over https', () => {
    expect(validateStrategyOutput(output({ claims: [{ text: 'x', sourceIds: ['s2'], assumption: false }] }), sources)).toEqual([
      'source s2 is not retrievable',
    ]);
  });

  it('blocks approval while a conflict is unresolved, and allows it after the team leader resolves it', () => {
    const conflicted = output({ conflicts: [{ withOutput: 'brand-1', resolution: null }] });
    expect(approveStrategyOutput(conflicted, sources, { id: 'owner-1', role: 'owner' })).toEqual({
      approved: false,
      problems: ['conflict with brand-1 is unresolved'],
    });
    const resolved = output({ conflicts: [{ withOutput: 'brand-1', resolution: 'keep the weekday claim as an assumption' }] });
    expect(approveStrategyOutput(resolved, sources, { id: 'owner-1', role: 'owner' })).toEqual({
      approved: true,
      approvedBy: 'owner-1',
      outputId: 'market-1',
      version: 1,
    });
  });

  it('lets only the human owner approve, never an agent role', () => {
    expect(approveStrategyOutput(output(), sources, { id: 'team-leader', role: 'team_leader' })).toEqual({
      approved: false,
      problems: ['only the human owner can approve strategy'],
    });
  });
});
