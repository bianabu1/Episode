// Department agent contracts (EP-0505). One accountable specialist per department, matching DEPARTMENTS in planner.ts. Each contract
// names only tools in TOOLS, and each tool is in the same group as the agents that use it. Publishing goes through the database
// functions, which check the same rules (see packages/db/test/department-contracts.test.ts).
import type { Department } from './planner.ts';

export interface AgentContract {
  agent_id: string;
  version: number;
  display_name: string;
  agent_role: string;
  department: Department;
  agent_group: 'customer';
  department_color_role: Department;
  identity_glyph_ref: string;
  allowed_tools: string[];
  permission_scope: string;
  input_schema_version: string;
  output_schema_version: string;
  timeout_seconds: number;
  retry_max: number;
  cost_limit_micros: number;
  escalation_rule: string;
}

export interface ToolContract {
  id: string;
  group: 'customer';
  risk: 'low' | 'medium' | 'high';
  permissions: string[];
  autonomy: 'autonomous' | 'approval_required';
}

export const TOOLS: readonly ToolContract[] = [
  { id: 'read_brief', group: 'customer', risk: 'low', permissions: ['brief:read'], autonomy: 'autonomous' },
  { id: 'draft_concept', group: 'customer', risk: 'low', permissions: ['brief:read'], autonomy: 'autonomous' },
  { id: 'render_asset', group: 'customer', risk: 'medium', permissions: ['asset:write'], autonomy: 'approval_required' },
  { id: 'schedule_post', group: 'customer', risk: 'medium', permissions: ['calendar:write'], autonomy: 'approval_required' },
];

const base = { version: 1, agent_group: 'customer' as const, input_schema_version: 'in.v1', output_schema_version: 'out.v1', retry_max: 2 };

export const DEPARTMENT_CONTRACTS: readonly AgentContract[] = [
  {
    ...base,
    agent_id: 'creative_writer',
    display_name: 'Creative Writer',
    agent_role: 'specialist',
    department: 'creative',
    department_color_role: 'creative',
    identity_glyph_ref: 'glyph/creative-writer',
    allowed_tools: ['read_brief', 'draft_concept'],
    permission_scope: 'brief:read',
    timeout_seconds: 120,
    cost_limit_micros: 1000,
    escalation_rule: 'escalate to the creative team leader after the last attempt',
  },
  {
    ...base,
    agent_id: 'production_renderer',
    display_name: 'Production Renderer',
    agent_role: 'specialist',
    department: 'production',
    department_color_role: 'production',
    identity_glyph_ref: 'glyph/production-renderer',
    allowed_tools: ['read_brief', 'render_asset'],
    permission_scope: 'brief:read asset:write',
    timeout_seconds: 300,
    cost_limit_micros: 5000,
    escalation_rule: 'escalate to the production team leader after the last attempt',
  },
  {
    ...base,
    agent_id: 'marketing_planner',
    display_name: 'Marketing Planner',
    agent_role: 'specialist',
    department: 'marketing',
    department_color_role: 'marketing',
    identity_glyph_ref: 'glyph/marketing-planner',
    allowed_tools: ['read_brief', 'schedule_post'],
    permission_scope: 'brief:read calendar:write',
    timeout_seconds: 120,
    cost_limit_micros: 1000,
    escalation_rule: 'escalate to the marketing team leader after the last attempt',
  },
];
