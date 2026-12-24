import { type AgentGroup, type Autonomy, createToolRegistry, type RiskLevel, type ToolDefinition } from './policy.ts';

// Shape of a row from the agent_tools table (database/migrations/0043_tool_registry.sql).
export interface AgentToolRow {
  id: string;
  agent_group: string;
  risk_level: string;
  required_permissions: string[];
  autonomy: string;
}

const GROUPS: readonly AgentGroup[] = ['customer', 'platform'];
const RISKS: readonly RiskLevel[] = ['low', 'medium', 'high', 'critical'];
const AUTONOMY: readonly Autonomy[] = ['autonomous', 'approval_required', 'restricted'];

// Builds the policy registry from stored rows. A row with an unknown value is an error, not a skipped tool: a tool that
// silently disappears would make its calls look unregistered for the wrong reason.
export function registryFromRows(rows: readonly AgentToolRow[]): Map<string, ToolDefinition> {
  const tools = rows.map((row): ToolDefinition => {
    const group = GROUPS.find((g) => g === row.agent_group);
    const riskLevel = RISKS.find((r) => r === row.risk_level);
    const autonomy = AUTONOMY.find((a) => a === row.autonomy);
    if (!group || !riskLevel || !autonomy) {
      throw new Error(`agent tool ${row.id} has an unknown group, risk or autonomy value`);
    }
    return { id: row.id, group, riskLevel, requiredPermissions: [...row.required_permissions], autonomy };
  });
  return createToolRegistry(tools);
}
