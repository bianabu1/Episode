import { describe, expect, it } from 'vitest';
import { DEPARTMENTS } from '../src/agents/planner.ts';
import { DEPARTMENT_CONTRACTS, TOOLS } from '../src/agents/department-contracts.ts';
import { evaluateToolCall, type AgentGrant } from '../src/agents/policy.ts';
import { registryFromRows } from '../src/agents/tool-rows.ts';

describe('department agent contracts (EP-0505)', () => {
  it('has exactly one specialist per department, with the same names as the planner', () => {
    const departments = DEPARTMENT_CONTRACTS.map((c) => c.department).sort();
    expect(departments).toEqual([...DEPARTMENTS].sort());
  });

  it('names only registered tools, in the same group, and the tools exist in the registry', () => {
    const registry = registryFromRows(TOOLS.map((t) => ({ id: t.id, agent_group: t.group, risk_level: t.risk, required_permissions: t.permissions, autonomy: t.autonomy })));
    for (const contract of DEPARTMENT_CONTRACTS) {
      for (const tool of contract.allowed_tools) {
        expect(registry.get(tool)?.group).toBe(contract.agent_group);
      }
    }
  });

  it('lets each specialist use its own tools, and refuses a tool from another department', () => {
    const registry = registryFromRows(TOOLS.map((t) => ({ id: t.id, agent_group: t.group, risk_level: t.risk, required_permissions: t.permissions, autonomy: t.autonomy })));
    const writer = DEPARTMENT_CONTRACTS.find((c) => c.agent_id === 'creative_writer')!;
    const grant: AgentGrant = { agentId: writer.agent_id, group: 'customer', allowedTools: writer.allowed_tools, permissionScope: writer.permission_scope.split(' ') };
    expect(evaluateToolCall(registry, grant, 'draft_concept')).toMatchObject({ decision: 'allow' });
    expect(evaluateToolCall(registry, grant, 'schedule_post')).toMatchObject({ decision: 'deny', reason: 'tool_not_allowed' });
  });
});
