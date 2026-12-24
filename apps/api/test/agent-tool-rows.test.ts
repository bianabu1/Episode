import { describe, expect, it } from 'vitest';
import { type AgentToolRow, registryFromRows } from '../src/agents/tool-rows.ts';
import { evaluateToolCall, type AgentGrant } from '../src/agents/policy.ts';

const rows: AgentToolRow[] = [
  { id: 'read_brief', agent_group: 'customer', risk_level: 'low', required_permissions: ['brief:read'], autonomy: 'autonomous' },
  { id: 'publish_asset', agent_group: 'customer', risk_level: 'high', required_permissions: ['asset:write'], autonomy: 'approval_required' },
];

const grant: AgentGrant = { agentId: 'brief_writer', group: 'customer', allowedTools: ['read_brief'], permissionScope: ['brief:read'] };

describe('tool registry loaded from agent_tools rows (EP-0507)', () => {
  it('feeds the policy engine with the stored tools, so a granted call is allowed', () => {
    const registry = registryFromRows(rows);
    expect(evaluateToolCall(registry, grant, 'read_brief')).toMatchObject({ decision: 'allow' });
  });

  it('denies a stored tool the agent was not granted, and a tool that is not stored at all', () => {
    const registry = registryFromRows(rows);
    expect(evaluateToolCall(registry, grant, 'publish_asset')).toMatchObject({ decision: 'deny', reason: 'tool_not_allowed' });
    expect(evaluateToolCall(registry, grant, 'delete_everything')).toMatchObject({ decision: 'deny', reason: 'unregistered_tool' });
  });

  it('refuses a row with an unknown value rather than dropping the tool', () => {
    expect(() => registryFromRows([{ ...rows[0]!, autonomy: 'always' }])).toThrow(/unknown group, risk or autonomy/);
  });
});
