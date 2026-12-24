import { AgentOpsPanel } from '../../../../src/agents-ui/AgentOpsPanel';
import { buildAgentOpsView } from '../../../../src/agents-ui/agent-ops-view';

// Stub registry and runs until the agent API serves live data.
export default function AgentsPage() {
  return (
    <AgentOpsPanel
      view={buildAgentOpsView(
        [{ id: 'brief_writer', displayName: 'Brief Writer', department: 'creative', group: 'customer', version: 1, status: 'published' }],
        [{ id: 'run-1', agentId: 'brief_writer', state: 'RUNNING', costMicros: 400, costLimitMicros: 1000, stopReason: null }],
      )}
    />
  );
}
