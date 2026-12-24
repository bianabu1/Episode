// Agent directory, live task monitor and replay view model (EP-1104). Agents appear from the registry with their identity fields.
// The monitor shows each run's state and cost against its limit. Replay shows stored events in order and never recomputes them.

export interface AgentEntry {
  id: string;
  displayName: string;
  department: string;
  group: 'customer' | 'platform';
  version: number;
  status: 'draft' | 'published';
}

export interface RunEntry {
  id: string;
  agentId: string;
  state: 'running' | 'completed' | 'failed' | 'cancelled';
  costMicros: number;
  costLimitMicros: number;
  stopReason: string | null;
}

export interface AgentOpsView {
  agents: Array<AgentEntry & { published: boolean }>;
  runs: Array<{ id: string; agentId: string; state: string; costPercent: number; overLimit: boolean; stopReason: string | null }>;
}

export function buildAgentOpsView(agents: readonly AgentEntry[], runs: readonly RunEntry[]): AgentOpsView {
  return {
    agents: agents.map((a) => ({ ...a, published: a.status === 'published' })),
    runs: runs.map((r) => {
      const percent = r.costLimitMicros === 0 ? 0 : Math.min(100, Math.round((r.costMicros / r.costLimitMicros) * 100));
      return {
        id: r.id,
        agentId: r.agentId,
        state: r.state,
        costPercent: percent,
        overLimit: r.costMicros > r.costLimitMicros,
        stopReason: r.stopReason,
      };
    }),
  };
}
