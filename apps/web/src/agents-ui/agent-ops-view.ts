// Agent directory, live task monitor and replay view model (EP-1104). Agents appear from the registry with their identity fields.
// The monitor shows each run's state and cost against its limit. Replay shows stored events in order and never recomputes them.

// The run states as stored in agent_task_runs.run_state (migration 0053).
export const RUN_STATES = [
  'ASSIGNED',
  'RUNNING',
  'WAITING_TOOL',
  'WAITING_DEPENDENCY',
  'WAITING_APPROVAL',
  'COMPLETED',
  'RETRY_PENDING',
  'BLOCKED',
  'FAILED',
  'CANCEL_REQUESTED',
  'CANCELLED',
] as const;
export type RunState = (typeof RUN_STATES)[number];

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
  state: RunState;
  costMicros: number;
  costLimitMicros: number;
  stopReason: string | null;
}

export interface ReplayEvent {
  seq: number;
  type: string;
  at: string;
  costMicros: number;
}

export interface AgentOpsView {
  agents: Array<AgentEntry & { published: boolean }>;
  runs: Array<{ id: string; agentId: string; state: RunState; costPercent: number; overLimit: boolean; stopReason: string | null }>;
}

// Shows stored events in sequence order. Each value is shown as stored; nothing is recomputed. A repeated sequence number is shown once.
export function buildReplayView(events: readonly ReplayEvent[]): ReplayEvent[] {
  const bySeq = new Map<number, ReplayEvent>();
  for (const event of events) if (!bySeq.has(event.seq)) bySeq.set(event.seq, { ...event });
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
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
