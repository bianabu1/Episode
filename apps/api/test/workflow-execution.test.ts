import { describe, expect, it } from 'vitest';
import { type WorkflowNode } from '../src/workflows/definition.ts';
import { type NodeStates, type StartGate, cancelPending, decideNodeRetry, readyNodes, recoverAfterRestart } from '../src/workflows/execution.ts';

// EP-0702: partial failure, cancellation mid-graph, a restart mid-run, and backoff with no repeated side effect.

const node = (id: string, overrides: Partial<WorkflowNode> = {}): WorkflowNode => ({
  id,
  type: 'task',
  schema: 's',
  owner: 'o',
  dependsOn: [],
  timeoutSeconds: 60,
  retry: { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 8000 },
  idempotent: true,
  approvalRule: 'none',
  compensation: null,
  observability: { metric: 'm' },
  ...overrides,
});
const definition = {
  workflowId: 'wf',
  nodes: [node('brief'), node('produce', { dependsOn: ['brief'] }), node('review', { dependsOn: ['produce'], approvalRule: 'art_director' }), node('publish', { dependsOn: ['review'], idempotent: false })],
};
const open: StartGate = { approvals: new Set(), policyAllows: () => true, reserve: () => true };
const states = (entries: Record<string, string>): NodeStates => new Map(Object.entries(entries) as Array<[string, never]>);

describe('execution rules (EP-0702)', () => {
  it('starts only nodes whose predecessors are complete', () => {
    expect(readyNodes(definition, states({ brief: 'pending', produce: 'pending', review: 'pending', publish: 'pending' }), open)).toEqual(['brief']);
    expect(readyNodes(definition, states({ brief: 'complete', produce: 'pending', review: 'pending', publish: 'pending' }), open)).toEqual(['produce']);
  });

  it('holds an approval-gated node until its approval exists, and skips it when policy or budget refuses', () => {
    const done = states({ brief: 'complete', produce: 'complete', review: 'pending', publish: 'pending' });
    expect(readyNodes(definition, done, open)).toEqual([]);
    expect(readyNodes(definition, done, { ...open, approvals: new Set(['review']) })).toEqual(['review']);
    expect(readyNodes(definition, done, { ...open, approvals: new Set(['review']), policyAllows: () => false })).toEqual([]);
    expect(readyNodes(definition, done, { ...open, approvals: new Set(['review']), reserve: () => false })).toEqual([]);
  });

  it('stops nodes that have not started on cancellation, and lets a running node finish', () => {
    const cancelled = cancelPending(states({ brief: 'complete', produce: 'running', review: 'pending', publish: 'pending' }));
    expect(Object.fromEntries(cancelled)).toEqual({ brief: 'complete', produce: 'running', review: 'cancelled', publish: 'cancelled' });
  });

  it('after a restart, re-runs an idempotent running node and reconciles a non-idempotent one, never repeating it', () => {
    const recovered = recoverAfterRestart(definition, states({ brief: 'complete', produce: 'running', review: 'complete', publish: 'running' }));
    expect(Object.fromEntries(recovered)).toEqual({ brief: 'complete', produce: 'pending', review: 'complete', publish: 'reconcile_required' });
  });

  it('backs off exponentially with jitter, honors the attempt limit, and never retries an unknown non-idempotent outcome directly', () => {
    expect(decideNodeRetry({ attempt: 1, node: node('a'), outcomeKnown: true, random: () => 0.5 })).toEqual({ action: 'retry', delayMs: 500 });
    expect(decideNodeRetry({ attempt: 3, node: node('a'), outcomeKnown: true, random: () => 0.5 })).toEqual({ action: 'give_up' });
    expect(decideNodeRetry({ attempt: 1, node: node('a', { idempotent: false }), outcomeKnown: false, random: () => 0 })).toEqual({
      action: 'reconcile_then_retry',
    });
  });
});
