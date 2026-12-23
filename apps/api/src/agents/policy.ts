// Tool registry and policy engine (EP-0507), with group isolation (EP-0510). The decision is deterministic
// code over the agent's published contract and the registered tool. No document or model text is an input,
// so text that instructs an agent cannot widen what it may call (prompt-injection guard).

export type AgentGroup = 'customer' | 'platform';
export type Autonomy = 'autonomous' | 'approval_required' | 'restricted';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface ToolDefinition {
  id: string;
  group: AgentGroup;
  riskLevel: RiskLevel;
  requiredPermissions: string[];
  autonomy: Autonomy;
}

export interface AgentGrant {
  agentId: string;
  group: AgentGroup;
  allowedTools: string[];
  permissionScope: string[]; // parsed from the published permission_scope, one entry per permission
}

export type DenyReason =
  | 'unregistered_tool'
  | 'tool_not_allowed'
  | 'group_mismatch'
  | 'permission_missing'
  | 'restricted_tool';

export type PolicyDecision =
  | { decision: 'allow'; agentId: string; tool: string }
  | { decision: 'needs_approval'; agentId: string; tool: string }
  | { decision: 'deny'; agentId: string; tool: string; reason: DenyReason };

const TOOL_ID = /^[a-z][a-z0-9_.]{1,79}$/;

export function createToolRegistry(tools: ToolDefinition[]): Map<string, ToolDefinition> {
  const registry = new Map<string, ToolDefinition>();
  for (const tool of tools) {
    if (!TOOL_ID.test(tool.id)) throw new Error(`invalid tool id: ${tool.id}`);
    if (registry.has(tool.id)) throw new Error(`duplicate tool id: ${tool.id}`);
    registry.set(tool.id, tool);
  }
  return registry;
}

// Evaluates one call. Checks run in a fixed order and the first failure decides, so the reason is stable.
export function evaluateToolCall(
  registry: ReadonlyMap<string, ToolDefinition>,
  agent: AgentGrant,
  toolId: string,
): PolicyDecision {
  const deny = (reason: DenyReason): PolicyDecision => ({ decision: 'deny', agentId: agent.agentId, tool: toolId, reason });

  const tool = registry.get(toolId);
  if (!tool) return deny('unregistered_tool');
  if (!agent.allowedTools.includes(toolId)) return deny('tool_not_allowed');
  if (tool.group !== agent.group) return deny('group_mismatch');
  const granted = new Set(agent.permissionScope);
  if (tool.requiredPermissions.some((permission) => !granted.has(permission))) return deny('permission_missing');
  if (tool.autonomy === 'restricted') return deny('restricted_tool');
  if (tool.autonomy === 'approval_required') return { decision: 'needs_approval', agentId: agent.agentId, tool: toolId };
  return { decision: 'allow', agentId: agent.agentId, tool: toolId };
}

// Every decision is recorded, including denials, so an unauthorized attempt is visible (EP-0507).
export function auditDecision(log: PolicyDecision[], decision: PolicyDecision): PolicyDecision[] {
  return [...log, decision];
}

// Separate queues per group (EP-0510). A platform agent never reads a customer queue, and the mapping
// is the only place a group becomes a queue, so the boundary is in one function.
export function queueFor(group: AgentGroup): string {
  return group === 'platform' ? 'agents.platform' : 'agents.customer';
}

// Storage prefixes per group (EP-0510). Customer agents may touch only their own organization's prefix
// (the one asset-routes uses: orgs/<org>/...). Platform agents may touch only platform/.
export function storageKeyAllowed(group: AgentGroup, orgId: string, key: string): boolean {
  if (group === 'platform') return key.startsWith('platform/');
  return key.startsWith(`orgs/${orgId}/`) && !key.includes('..');
}

export function parsePermissionScope(scope: string): string[] {
  return scope
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}
