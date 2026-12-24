import { describe, expect, it } from 'vitest';
import { buildAgentOpsView, buildReplayView, RUN_STATES } from '../src/agents-ui/agent-ops-view';

// EP-1104: the monitor shows all eleven stored run states, and replay shows stored events in order without recomputing them.
describe('agent directory, monitor and replay (EP-1104)', () => {
  it('shows a waiting run with its state and flags a run over its cost limit', () => {
    const view = buildAgentOpsView([], [
      { id: 'r1', agentId: 'publisher', state: 'WAITING_APPROVAL', costMicros: 300, costLimitMicros: 1000, stopReason: null },
      { id: 'r2', agentId: 'writer', state: 'FAILED', costMicros: 1500, costLimitMicros: 1000, stopReason: 'cost_limit_exceeded' },
    ]);
    expect(view.runs[0]).toMatchObject({ state: 'WAITING_APPROVAL', costPercent: 30, overLimit: false });
    expect(view.runs[1]).toMatchObject({ overLimit: true, stopReason: 'cost_limit_exceeded' });
  });

  it('covers every stored run state', () => {
    expect(RUN_STATES).toHaveLength(11);
    expect(RUN_STATES).toContain('CANCEL_REQUESTED');
  });

  it('replays stored events in sequence order, keeping each stored value and showing a repeated sequence once', () => {
    const replay = buildReplayView([
      { seq: 3, type: 'output', at: '2026-12-24T10:03:00Z', costMicros: 200 },
      { seq: 1, type: 'context_load', at: '2026-12-24T10:01:00Z', costMicros: 0 },
      { seq: 2, type: 'tool_call', at: '2026-12-24T10:02:00Z', costMicros: 100 },
      { seq: 2, type: 'tool_call', at: '2026-12-24T10:02:00Z', costMicros: 100 },
    ]);
    expect(replay.map((e) => e.seq)).toEqual([1, 2, 3]);
    expect(replay[2]).toMatchObject({ type: 'output', costMicros: 200 });
  });
});
