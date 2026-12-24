// Platform operations agents (EP-1109, guide section 11). Platform agents read metrics, logs and status to report and to
// recommend. They may not write to customer data, deploy, change prices, change routing, or approve anything. A proposed action
// becomes real only after a human applies it. Every agent action is recorded, including the ones refused.

export const PLATFORM_AGENT_ALLOWED = ['read_metrics', 'read_logs', 'read_status', 'propose_action'] as const;
export const PLATFORM_AGENT_REFUSED = ['write_customer_data', 'deploy', 'change_price', 'change_routing', 'approve'] as const;

export type PlatformAgentAction = (typeof PLATFORM_AGENT_ALLOWED)[number] | (typeof PLATFORM_AGENT_REFUSED)[number];

export interface AgentActionRecord {
  agentId: string;
  action: string;
  allowed: boolean;
  applied: boolean;
}

export function platformAgentMay(action: string): boolean {
  return (PLATFORM_AGENT_ALLOWED as readonly string[]).includes(action);
}

// A proposal is stored and waits. Applying it needs a human, and the agent never applies one itself.
export function proposeAction(log: AgentActionRecord[], agentId: string, action: string): AgentActionRecord[] {
  const allowed = platformAgentMay(action) || action === 'propose_action';
  return [...log, { agentId, action, allowed, applied: false }];
}

export function applyProposal(log: AgentActionRecord[], index: number, humanId: string | null): AgentActionRecord[] {
  const entry = log[index];
  if (!entry) throw new Error('no such proposal');
  if (humanId === null) throw new Error('a human must apply a proposal');
  return log.map((record, i) => (i === index ? { ...record, applied: true } : record));
}
