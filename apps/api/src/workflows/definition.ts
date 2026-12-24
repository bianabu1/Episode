// Workflow definition model (EP-0701, guide section 9). A workflow is a versioned directed graph. Every node declares its
// type, schema, owner, dependencies, timeout, retry rule, idempotency declaration, approval rule, compensation and
// observability metadata. Cycles are rejected at save time. Published versions are immutable, and an edit creates a new
// version. An execution is pinned to the version it started on.

export const NODE_TYPES = ['task', 'quality_gate', 'art_director_approval', 'notify', 'publish'] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export interface WorkflowNode {
  id: string;
  type: NodeType;
  schema: string;
  owner: string;
  dependsOn: readonly string[];
  timeoutSeconds: number;
  retry: { maxAttempts: number; baseDelayMs: number; maxDelayMs: number };
  idempotent: boolean; // false means a retry needs reconciliation first (EP-0702)
  approvalRule: 'none' | 'owner' | 'art_director';
  compensation: string | null; // the node that undoes this node's external effect, or null
  observability: { metric: string };
}

export interface WorkflowDefinition {
  workflowId: string;
  nodes: readonly WorkflowNode[];
}

export function validateDefinition(definition: WorkflowDefinition): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const node of definition.nodes) {
    if (ids.has(node.id)) problems.push(`duplicate node ${node.id}`);
    ids.add(node.id);
    if (!(NODE_TYPES as readonly string[]).includes(node.type)) problems.push(`node ${node.id} has unknown type ${node.type}`);
    if (node.schema.trim() === '' || node.owner.trim() === '') problems.push(`node ${node.id} needs a schema and an owner`);
    if (!Number.isFinite(node.timeoutSeconds) || node.timeoutSeconds <= 0) problems.push(`node ${node.id} needs a positive timeout`);
    if (!Number.isInteger(node.retry.maxAttempts) || node.retry.maxAttempts < 1) problems.push(`node ${node.id} needs at least one attempt`);
    if (node.type === 'quality_gate' && node.approvalRule === 'none') problems.push(`quality gate ${node.id} needs an approval rule`);
    if (node.observability.metric.trim() === '') problems.push(`node ${node.id} needs an observability metric`);
  }
  for (const node of definition.nodes) {
    for (const dep of node.dependsOn) {
      if (!ids.has(dep)) problems.push(`node ${node.id} depends on unknown node ${dep}`);
    }
  }
  if (problems.length === 0 && topologicalOrder(definition.nodes) === null) problems.push('workflow contains a cycle');
  return problems;
}

// Kahn's algorithm. Returns null when a cycle exists.
export function topologicalOrder(nodes: readonly WorkflowNode[]): string[] | null {
  const indegree = new Map(nodes.map((n) => [n.id, n.dependsOn.length]));
  const dependents = new Map<string, string[]>();
  for (const node of nodes) {
    for (const dep of node.dependsOn) dependents.set(dep, [...(dependents.get(dep) ?? []), node.id]);
  }
  const queue = nodes.filter((n) => n.dependsOn.length === 0).map((n) => n.id);
  const order: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    order.push(id);
    for (const next of dependents.get(id) ?? []) {
      const remaining = indegree.get(next)! - 1;
      indegree.set(next, remaining);
      if (remaining === 0) queue.push(next);
    }
  }
  return order.length === nodes.length ? order : null;
}

export interface PublishedWorkflow {
  workflowId: string;
  version: number;
  definition: WorkflowDefinition;
}

export interface WorkflowStore {
  saveDraft(definition: WorkflowDefinition): { version: number };
  publish(workflowId: string): PublishedWorkflow;
  published(workflowId: string, version: number): PublishedWorkflow | null;
}

export function createWorkflowStore(): WorkflowStore {
  const drafts = new Map<string, { version: number; definition: WorkflowDefinition }>();
  const versions = new Map<string, PublishedWorkflow[]>();

  return {
    saveDraft(definition) {
      const problems = validateDefinition(definition);
      if (problems.length > 0) throw new Error(`invalid workflow: ${problems.join('; ')}`);
      const previous = drafts.get(definition.workflowId);
      const version = (previous?.version ?? 0) + 1;
      drafts.set(definition.workflowId, { version, definition: Object.freeze({ ...definition, nodes: [...definition.nodes] }) as WorkflowDefinition });
      return { version };
    },
    publish(workflowId) {
      const draft = drafts.get(workflowId);
      if (!draft) throw new Error(`no draft for workflow ${workflowId}`);
      const list = versions.get(workflowId) ?? [];
      if (list.some((v) => v.version === draft.version)) throw new Error(`version ${draft.version} is already published`);
      const published: PublishedWorkflow = { workflowId, version: draft.version, definition: draft.definition };
      versions.set(workflowId, [...list, published]);
      return published;
    },
    published(workflowId, version) {
      return (versions.get(workflowId) ?? []).find((v) => v.version === version) ?? null;
    },
  };
}
