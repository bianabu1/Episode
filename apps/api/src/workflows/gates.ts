// Gate enforcement for delivery (EP-0709, guide sections 17.5 and 18.2). Every quality gate and art-director approval
// that sits upstream of a delivery node must have passed for the same asset version. A pass for one version never
// counts for another, so a changed asset needs its gates again.

import { type WorkflowDefinition, type WorkflowNode } from './definition.ts';

export interface GateDecision {
  nodeId: string;
  assetVersion: string;
  outcome: 'pass' | 'fail';
  decidedBy: string;
}

const GATE_TYPES: ReadonlySet<WorkflowNode['type']> = new Set(['quality_gate', 'art_director_approval']);

function upstreamOf(definition: WorkflowDefinition, nodeId: string): WorkflowNode[] {
  const byId = new Map(definition.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const visit = (id: string): void => {
    for (const dep of byId.get(id)?.dependsOn ?? []) {
      if (seen.has(dep)) continue;
      seen.add(dep);
      visit(dep);
    }
  };
  visit(nodeId);
  return [...seen].map((id) => byId.get(id)!).filter(Boolean);
}

// Returns the gates that block delivery of assetVersion through deliveryNodeId, in definition order. An empty list means
// it may proceed.
export function deliveryBlockers(
  definition: WorkflowDefinition,
  deliveryNodeId: string,
  decisions: readonly GateDecision[],
  assetVersion: string,
): string[] {
  const upstream = new Set(upstreamOf(definition, deliveryNodeId).map((n) => n.id));
  const gates = definition.nodes.filter((n) => upstream.has(n.id) && GATE_TYPES.has(n.type));
  return gates
    .filter((gate) => !passedFor(decisions, gate.id, assetVersion))
    .map((gate) => gate.id);
}

function passedFor(decisions: readonly GateDecision[], nodeId: string, assetVersion: string): boolean {
  return decisions.some((d) => d.nodeId === nodeId && d.assetVersion === assetVersion && d.outcome === 'pass');
}

// The gate nodes that have passed for this asset version. The execution engine (EP-0702) uses this as its approval set,
// so an approval-gated node can start only after its gate has passed for the same version.
export function approvalsFor(definition: WorkflowDefinition, decisions: readonly GateDecision[], assetVersion: string): Set<string> {
  return new Set(definition.nodes.filter((n) => GATE_TYPES.has(n.type) && passedFor(decisions, n.id, assetVersion)).map((n) => n.id));
}
