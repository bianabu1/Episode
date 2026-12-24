import { describe, expect, it } from 'vitest';
import { type WorkflowNode, createWorkflowStore, validateDefinition } from '../src/workflows/definition.ts';

// EP-0701: cycles are rejected at save time, published versions are immutable, and a run stays on the version it started on.

const node = (id: string, overrides: Partial<WorkflowNode> = {}): WorkflowNode => ({
  id,
  type: 'task',
  schema: 'brief.v1',
  owner: 'team-leader',
  dependsOn: [],
  timeoutSeconds: 600,
  retry: { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
  idempotent: true,
  approvalRule: 'none',
  compensation: null,
  observability: { metric: `${id}.duration` },
  ...overrides,
});
const linear = (workflowId: string) => ({ workflowId, nodes: [node('brief'), node('produce', { dependsOn: ['brief'] })] });

describe('workflow definition model (EP-0701)', () => {
  it('accepts an acyclic graph', () => {
    expect(validateDefinition(linear('wf-1'))).toEqual([]);
  });

  it('rejects a cycle at save time', () => {
    const cyclic = { workflowId: 'wf-2', nodes: [node('a', { dependsOn: ['b'] }), node('b', { dependsOn: ['a'] })] };
    expect(validateDefinition(cyclic)).toEqual(['workflow contains a cycle']);
    expect(() => createWorkflowStore().saveDraft(cyclic)).toThrow(/cycle/);
  });

  it('requires an approval rule on quality gates and rejects unknown dependencies', () => {
    const problems = validateDefinition({
      workflowId: 'wf-3',
      nodes: [node('gate', { type: 'quality_gate', approvalRule: 'none' }), node('x', { dependsOn: ['missing'] })],
    });
    expect(problems).toEqual(['quality gate gate needs an approval rule', 'node x depends on unknown node missing']);
  });

  it('keeps a published version immutable, and an edit creates a new version', () => {
    const store = createWorkflowStore();
    store.saveDraft(linear('wf-4'));
    const v1 = store.publish('wf-4');
    expect(() => store.publish('wf-4')).toThrow(/already published/);

    store.saveDraft({ workflowId: 'wf-4', nodes: [node('brief'), node('produce', { dependsOn: ['brief'], timeoutSeconds: 900 })] });
    const v2 = store.publish('wf-4');

    expect(v2.version).toBe(2);
    expect(store.published('wf-4', 1)).toEqual(v1);
    expect(store.published('wf-4', 1)!.definition.nodes[1]!.timeoutSeconds).toBe(600);
  });
});
