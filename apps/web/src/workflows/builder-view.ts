// Workflow builder view model (EP-0703). Shows a workflow's nodes in order, with each node's type, owner, dependencies and approval
// rule. Validation (cycles, unknown dependencies) is computed by the API on save and passed in, so this view never edits a graph it
// has not validated.

export interface BuilderNode {
  id: string;
  type: string;
  owner: string;
  dependsOn: readonly string[];
  approvalRule: string;
}

export interface BuilderView {
  nodes: Array<{ id: string; type: string; owner: string; after: string; approval: string; gate: boolean }>;
  canPublish: boolean;
  problems: readonly string[];
}

const GATE_TYPES = new Set(['quality_gate', 'art_director_approval']);

export function buildBuilderView(nodes: readonly BuilderNode[], problems: readonly string[]): BuilderView {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.type,
      owner: n.owner,
      after: n.dependsOn.length === 0 ? 'start' : n.dependsOn.join(', '),
      approval: n.approvalRule,
      gate: GATE_TYPES.has(n.type),
    })),
    canPublish: problems.length === 0,
    problems: [...problems],
  };
}
