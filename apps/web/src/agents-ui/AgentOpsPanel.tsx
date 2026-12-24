import { Card } from '../components/ui/Card';
import { type AgentOpsView } from './agent-ops-view';

export function AgentOpsPanel({ view }: { view: AgentOpsView }) {
  return (
    <section aria-labelledby="agents-heading">
      <h1 id="agents-heading">Agents</h1>
      <Card>
        <h2>Directory</h2>
        <ul>
          {view.agents.map((a) => (
            <li key={a.id}>
              {a.displayName} · {a.department} · {a.group} · v{a.version} · {a.published ? 'published' : 'draft'}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2>Live runs</h2>
        <ul>
          {view.runs.map((r) => (
            <li key={r.id}>
              {r.agentId} · {r.state} · cost {r.costPercent}% of limit
              {r.overLimit && <strong role="alert"> over limit</strong>}
              {r.stopReason && <span> · stopped: {r.stopReason}</span>}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
