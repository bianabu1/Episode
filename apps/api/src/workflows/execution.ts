// Execution rules (EP-0702, guide section 9). A node may start only when every predecessor is complete, its required
// approval exists, policy allows it, and its budget reservation succeeds. Retries use exponential backoff with jitter.
// A non-idempotent node is never repeated after an unknown outcome until it has been reconciled. Cancellation stops
// nodes that have not started; a node already running is left to finish, so no side effect is abandoned half-way.

import { type WorkflowDefinition, type WorkflowNode, topologicalOrder } from './definition.ts';

export type NodeStatus = 'pending' | 'running' | 'complete' | 'failed' | 'cancelled' | 'reconcile_required';
export type NodeStates = ReadonlyMap<string, NodeStatus>;

export interface StartGate {
  approvals: ReadonlySet<string>; // node ids with a recorded approval
  policyAllows: (node: WorkflowNode) => boolean;
  reserve: (node: WorkflowNode) => boolean; // reserves budget or resources; false skips the node for now
}

export function readyNodes(definition: WorkflowDefinition, states: NodeStates, gate: StartGate): string[] {
  const order = topologicalOrder(definition.nodes);
  if (order === null) throw new Error('cannot execute a workflow with a cycle');
  const byId = new Map(definition.nodes.map((n) => [n.id, n]));
  const ready: string[] = [];
  for (const id of order) {
    const node = byId.get(id)!;
    if (states.get(id) !== 'pending') continue;
    if (!node.dependsOn.every((dep) => states.get(dep) === 'complete')) continue;
    if (node.approvalRule !== 'none' && !gate.approvals.has(id)) continue;
    if (!gate.policyAllows(node)) continue;
    if (!gate.reserve(node)) continue;
    ready.push(id);
  }
  return ready;
}

// Cancellation stops nodes that have not started. Running nodes keep their state until they finish.
export function cancelPending(states: NodeStates): Map<string, NodeStatus> {
  const next = new Map<string, NodeStatus>();
  for (const [id, status] of states) next.set(id, status === 'pending' ? 'cancelled' : status);
  return next;
}

// After a worker restart, a node that was running has an unknown outcome. An idempotent node may be re-run safely.
// A non-idempotent node is marked for reconciliation and is never repeated automatically.
export function recoverAfterRestart(definition: WorkflowDefinition, states: NodeStates): Map<string, NodeStatus> {
  const byId = new Map(definition.nodes.map((n) => [n.id, n]));
  const next = new Map<string, NodeStatus>();
  for (const [id, status] of states) {
    if (status !== 'running') {
      next.set(id, status);
      continue;
    }
    next.set(id, byId.get(id)!.idempotent ? 'pending' : 'reconcile_required');
  }
  return next;
}

export interface RetryInput {
  attempt: number; // 1-based attempt that just failed
  node: WorkflowNode;
  outcomeKnown: boolean; // false when the side effect may have happened
  random: () => number;
}

export type RetryDecision = { action: 'retry'; delayMs: number } | { action: 'reconcile_then_retry' } | { action: 'give_up' };

// Full-jitter exponential backoff, capped at the node's maximum. An unknown outcome on a non-idempotent node is never
// retried directly, because that could repeat an external side effect.
export function decideNodeRetry(input: RetryInput): RetryDecision {
  if (input.attempt >= input.node.retry.maxAttempts) return { action: 'give_up' };
  if (!input.outcomeKnown && !input.node.idempotent) return { action: 'reconcile_then_retry' };
  const { baseDelayMs, maxDelayMs } = input.node.retry;
  const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** (input.attempt - 1));
  return { action: 'retry', delayMs: Math.floor(input.random() * ceiling) };
}
