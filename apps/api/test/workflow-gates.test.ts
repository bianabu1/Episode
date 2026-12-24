import { describe, expect, it } from 'vitest';
import { type WorkflowDefinition, type WorkflowNode } from '../src/workflows/definition.ts';
import { type GateDecision, approvalsFor, deliveryBlockers } from '../src/workflows/gates.ts';

// EP-0709: a client-facing delivery is blocked by any upstream gate that did not pass this exact asset version.

const node = (id: string, overrides: Partial<WorkflowNode> = {}): WorkflowNode => ({
  id,
  type: 'task',
  schema: 's',
  owner: 'o',
  dependsOn: [],
  timeoutSeconds: 60,
  retry: { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1 },
  idempotent: true,
  approvalRule: 'none',
  compensation: null,
  observability: { metric: 'm' },
  ...overrides,
});
const definition: WorkflowDefinition = {
  workflowId: 'wf',
  nodes: [
    node('produce'),
    node('quality', { type: 'quality_gate', approvalRule: 'owner', dependsOn: ['produce'] }),
    node('art', { type: 'art_director_approval', approvalRule: 'art_director', dependsOn: ['quality'] }),
    node('deliver', { type: 'publish', dependsOn: ['art'] }),
    node('unrelated', { type: 'quality_gate', approvalRule: 'owner' }),
  ],
};
const pass = (nodeId: string, assetVersion: string): GateDecision => ({ nodeId, assetVersion, outcome: 'pass', decidedBy: 'reviewer' });

describe('gate nodes block delivery (EP-0709)', () => {
  it('blocks delivery until every upstream gate has passed for the asset version', () => {
    expect(deliveryBlockers(definition, 'deliver', [], 'v1')).toEqual(['quality', 'art']);
    expect(deliveryBlockers(definition, 'deliver', [pass('quality', 'v1')], 'v1')).toEqual(['art']);
    expect(deliveryBlockers(definition, 'deliver', [pass('quality', 'v1'), pass('art', 'v1')], 'v1')).toEqual([]);
  });

  it('does not carry a pass over to an edited asset version', () => {
    expect(deliveryBlockers(definition, 'deliver', [pass('quality', 'v1'), pass('art', 'v1')], 'v2')).toEqual(['quality', 'art']);
  });

  it('lets only gates that passed for this version set the approvals the engine uses', () => {
    const decisions = [pass('quality', 'v1'), { nodeId: 'art', assetVersion: 'v1', outcome: 'fail' as const, decidedBy: 'art-director' }];
    expect([...approvalsFor(definition, decisions, 'v1')]).toEqual(['quality']);
    expect([...approvalsFor(definition, [pass('quality', 'v1')], 'v2')]).toEqual([]);
  });

  it('treats a failed gate as blocking, and ignores gates that are not upstream of the delivery', () => {
    const failed: GateDecision = { nodeId: 'quality', assetVersion: 'v1', outcome: 'fail', decidedBy: 'reviewer' };
    expect(deliveryBlockers(definition, 'deliver', [failed, pass('art', 'v1')], 'v1')).toEqual(['quality']);
    expect(deliveryBlockers(definition, 'deliver', [pass('quality', 'v1'), pass('art', 'v1')], 'v1')).not.toContain('unrelated');
  });
});
