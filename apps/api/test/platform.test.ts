import { describe, expect, it } from 'vitest';
import { allowsReads, allowsWrites, transitionTenant, type TenantRecord } from '../src/platform/tenants.ts';
import { changeRouter, restoreFrom, type RouterConfig } from '../src/platform/router-admin.ts';
import { type AgentActionRecord, applyProposal, platformAgentMay, proposeAction } from '../src/platform/platform-agents.ts';

// EP-1102: suspension blocks writes; deletion needs two approvers and follows suspension and closing.
// EP-1118: a router change needs a reason and benchmark evidence; the previous configuration can be restored.
// EP-1109: platform agents read and propose; they never write customer data, deploy, change price or routing, or approve.

const tenant: TenantRecord = { id: 'org-1', state: 'active', history: [] };

describe('SaaS tenant management (EP-1102)', () => {
  it('suspends a tenant so it can be read but not written', () => {
    const suspended = transitionTenant(tenant, 'suspended', 'unpaid invoice', ['owner-1']);
    expect(suspended.state).toBe('suspended');
    expect(allowsWrites(suspended.state)).toBe(false);
    expect(allowsReads(suspended.state)).toBe(true);
  });

  it('refuses deletion without a suspension and closing period, and needs two approvers', () => {
    expect(() => transitionTenant(tenant, 'deleted', 'customer request', ['a', 'b'])).toThrow(/cannot move a tenant from active to deleted/);
    const closing = transitionTenant(transitionTenant(tenant, 'suspended', 'request', ['a']), 'closing', 'request', ['a']);
    expect(() => transitionTenant(closing, 'deleted', 'request', ['a'])).toThrow(/two different approvers/);
    expect(transitionTenant(closing, 'deleted', 'request', ['a', 'b']).state).toBe('deleted');
  });
});

describe('router admin controls (EP-1118)', () => {
  const current: RouterConfig = { version: 1, weights: { 'provider-a/model-1': 70, 'provider-b/model-2': 30 } };

  it('records every change with who, why and the benchmark it rests on', () => {
    const { config, record } = changeRouter(current, { 'provider-a/model-1': 40, 'provider-b/model-2': 60 }, {
      at: '2026-06-01T10:00:00Z',
      by: 'router-admin-1',
      reason: 'provider-b leads on latency',
      benchmarkRef: 'docs/adr/0070-benchmark.md',
    });
    expect(config.version).toBe(2);
    expect(record.from).toEqual(current);
    expect(record.benchmarkRef).toBe('docs/adr/0070-benchmark.md');
  });

  it('refuses a change without a benchmark or a reason, and a weight outside range', () => {
    const base = { at: '2026-06-01T10:00:00Z', by: 'admin', reason: 'tune', benchmarkRef: '' };
    expect(() => changeRouter(current, { 'provider-a/model-1': 50 }, base)).toThrow(/benchmark reference/);
    expect(() => changeRouter(current, { 'provider-a/model-1': 150 }, { ...base, benchmarkRef: 'x' })).toThrow(/between 0 and 100/);
  });

  it('restores the replaced configuration as a new version, so history is not rewritten', () => {
    const { record } = changeRouter(current, { 'provider-a/model-1': 40, 'provider-b/model-2': 60 }, {
      at: '2026-06-01T10:00:00Z',
      by: 'admin',
      reason: 'tune',
      benchmarkRef: 'bench-2',
    });
    expect(restoreFrom(record)).toEqual({ version: 3, weights: current.weights });
  });
});

describe('platform operations agents (EP-1109)', () => {
  it('may read and propose, and may not write customer data, deploy, change price or routing, or approve', () => {
    expect(platformAgentMay('read_metrics')).toBe(true);
    expect(platformAgentMay('propose_action')).toBe(true);
    for (const forbidden of ['write_customer_data', 'deploy', 'change_price', 'change_routing', 'approve']) {
      expect(platformAgentMay(forbidden)).toBe(false);
    }
  });

  it('records refused attempts and applies a proposal only with a human', () => {
    let log: AgentActionRecord[] = [];
    log = proposeAction(log, 'ops-agent', 'deploy');
    expect(log[0]).toMatchObject({ action: 'deploy', allowed: false, applied: false });
    log = proposeAction(log, 'ops-agent', 'propose_action');
    expect(() => applyProposal(log, 1, null)).toThrow(/human must apply/);
    expect(applyProposal(log, 1, 'human-9')[1]!.applied).toBe(true);
  });
});
