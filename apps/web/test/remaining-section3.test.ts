import { describe, expect, it } from 'vitest';
import { buildGuideView } from '../src/guide-ui/guide-view';
import { buildStaffGuideView } from '../src/staff-guide/staff-guide-view';
import { buildFunnelView } from '../src/onboarding-analytics/funnel-view';
import { buildCoverageView } from '../src/assurance-map/coverage-view';

// EP-0513, EP-1112, EP-1114, EP-1209: the Guide answers only with sources; rates show no value without a base; a funnel drop needs a
// prior count; a control without current evidence is never shown as covered.

describe('Guide interface (EP-0513)', () => {
  const actions = [
    { type: 'navigate' as const, label: 'Open campaigns', allowed: true, neverByBot: false },
    { type: 'open_dialog' as const, label: 'Delete account', allowed: true, neverByBot: true },
    { type: 'navigate' as const, label: 'Billing (no access)', allowed: false, neverByBot: false },
  ];

  it('says it does not know when an answer has no source', () => {
    const view = buildGuideView({ text: 'Probably this.', sources: [] }, actions);
    expect(view.body).toMatch(/I don't know yet/);
    expect(view.actions).toEqual([]);
  });

  it('shows the sourced answer and only the actions the user may take, never a never-by-bot action', () => {
    const view = buildGuideView({ text: 'Exports are under Settings.', sources: [{ title: 'Exports', url: '/help/exports' }] }, actions);
    expect(view.sources).toHaveLength(1);
    expect(view.actions.map((a) => a.label)).toEqual(['Open campaigns']);
  });
});

describe('Staff Guide metrics (EP-1112)', () => {
  it('shows no rate when there are no questions, and rates otherwise', () => {
    expect(buildStaffGuideView({ questions: 0, answeredWithSource: 0, unanswered: 0, lowRated: 0 }).answerRate).toBe('No questions yet');
    expect(buildStaffGuideView({ questions: 8, answeredWithSource: 6, unanswered: 2, lowRated: 1 })).toEqual({
      answerRate: '75%',
      unansweredRate: '25%',
      lowRatedRate: '13%',
    });
  });
});

describe('Onboarding analytics (EP-1114)', () => {
  it('shows the drop from the previous step, and no drop where there is no prior count', () => {
    const rows = buildFunnelView([
      { name: 'signed up', reached: 100 },
      { name: 'created campaign', reached: 60 },
      { name: 'approved asset', reached: null },
    ]);
    expect(rows.map((r) => [r.reached, r.dropFromPrevious])).toEqual([
      ['100', 'n/a'],
      ['60', '40%'],
      ['No data yet', 'n/a'],
    ]);
  });
});

describe('Coverage map (EP-1209)', () => {
  const today = '2026-06-01';
  it('never shows a control without evidence as covered', () => {
    const rows = buildCoverageView([{ id: 'c1', name: 'access review', everyDays: 90, lastEvidenceOn: null }], today);
    expect(rows[0]).toMatchObject({ status: 'uncovered', ageDays: null });
  });

  it('marks evidence inside its frequency as covered, late evidence as stale, and very old as uncovered', () => {
    const rows = buildCoverageView(
      [
        { id: 'fresh', name: 'a', everyDays: 90, lastEvidenceOn: '2026-05-01' },
        { id: 'late', name: 'b', everyDays: 90, lastEvidenceOn: '2026-01-15' },
        { id: 'old', name: 'c', everyDays: 30, lastEvidenceOn: '2025-01-01' },
      ],
      today,
    );
    expect(rows.map((r) => r.status)).toEqual(['covered', 'stale', 'uncovered']);
  });
});
