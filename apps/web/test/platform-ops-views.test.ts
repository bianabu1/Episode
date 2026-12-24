import { describe, expect, it } from 'vitest';
import { buildExecutiveView } from '../src/executive/executive-view';
import { buildAgentOpsView } from '../src/agents-ui/agent-ops-view';
import { buildReleaseCenterView } from '../src/release-centers/release-center-view';
import { buildFinanceView } from '../src/finance/finance-view';

// EP-1101, EP-1104, EP-1107, EP-1117: missing data is shown as missing; a failed or absent check blocks release; a
// month-end figure waits for a human; agent cost over its limit is flagged.

describe('Executive overview (EP-1101)', () => {
  it('shows no data yet rather than zero, and flags only real problems', () => {
    const view = buildExecutiveView({ activeTenants: 12, suspendedTenants: 0, openIncidents: null, releasesBlocked: 2, driftFindings: 0 });
    expect(view.tiles.find((t) => t.label === 'Open incidents')).toEqual({ label: 'Open incidents', display: 'No data yet', attention: false });
    expect(view.tiles.find((t) => t.label === 'Releases blocked')).toMatchObject({ display: '2', attention: true });
    expect(view.tiles.find((t) => t.label === 'Suspended tenants')).toMatchObject({ attention: false });
  });
});

describe('Agent directory and monitor (EP-1104)', () => {
  it('flags a run whose cost is over its limit, and shows a published agent as published', () => {
    const view = buildAgentOpsView(
      [{ id: 'brief_writer', displayName: 'Brief Writer', department: 'creative', group: 'customer', version: 1, status: 'published' }],
      [{ id: 'run-1', agentId: 'brief_writer', state: 'FAILED', costMicros: 1500, costLimitMicros: 1000, stopReason: 'cost_limit_exceeded' }],
    );
    expect(view.agents[0]!.published).toBe(true);
    expect(view.runs[0]).toMatchObject({ overLimit: true, costPercent: 100, stopReason: 'cost_limit_exceeded' });
  });
});

describe('QA, security and release centers (EP-1107)', () => {
  it('shows a check with no result as missing, and does not release', () => {
    const view = buildReleaseCenterView({
      commit: 'abc',
      requiredChecks: ['unit', 'security-scan'],
      results: [{ name: 'unit', commit: 'abc', passed: true }],
      approvedBy: 'owner',
    });
    expect(view.rows).toEqual([
      { check: 'unit', status: 'passed' },
      { check: 'security-scan', status: 'missing' },
    ]);
    expect(view.releasable).toBe(false);
  });

  it('releases only when every check passed on this commit and a person approved', () => {
    const view = buildReleaseCenterView({
      commit: 'abc',
      requiredChecks: ['unit'],
      results: [{ name: 'unit', commit: 'abc', passed: true }],
      approvedBy: null,
    });
    expect(view.releasable).toBe(false);
    expect(view.approval).toBe('No approval recorded');
  });
});

describe('Financial intelligence (EP-1117)', () => {
  it('holds month-end until the exceptions are reviewed', () => {
    const exceptions = { finalizedTotalCents: 80_000, unmatchedRecords: 2, humanReviewed: false, failureCosts: [] };
    expect(buildFinanceView(exceptions).monthEnd).toBe('Awaiting human review of exceptions');
    expect(buildFinanceView({ ...exceptions, humanReviewed: true }).monthEnd).toBe('Publishable');
    expect(buildFinanceView({ ...exceptions, unmatchedRecords: null }).monthEnd).toBe('Not yet computed');
  });

  it('shows the finalized total in dollars and labels each failure cost by provider, model and content type', () => {
    const view = buildFinanceView({
      finalizedTotalCents: 80_050,
      unmatchedRecords: 0,
      humanReviewed: false,
      failureCosts: [{ provider: 'provider-a', model: 'model-v2', contentType: 'short_form_video', unrecoveredCredits: 40 }],
    });
    expect(view.finalized).toBe('$800.50');
    expect(view.failures[0]!.label).toBe('provider-a / model-v2 / short_form_video');
  });
});
