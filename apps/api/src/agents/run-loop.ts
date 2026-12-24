// Run loop for an orchestrated plan (EP-0505, EP-0506). It repeatedly asks advance() what can start, runs those tasks through an
// executor port, and stops when the plan is finished, waiting on a human approval, over its cost limit, or stalled. The loop never
// decides policy itself: approvals and tool permissions stay in the policy engine and approval gates.
import { advance, awaitingApproval, type PlanTaskStatus, type PlannedTask } from './orchestrator.ts';

export interface TaskOutcome {
  status: 'completed' | 'failed';
  costMicros: number;
}

export interface TaskExecutor {
  run(taskId: string): Promise<TaskOutcome>;
}

export type RunStopReason = 'completed' | 'failed' | 'awaiting_approval' | 'cost_limit' | 'stalled';

export interface RunResult {
  stopReason: RunStopReason;
  statuses: Map<string, PlanTaskStatus>;
  awaitingApproval: string[];
  costMicros: number;
}

export async function runPlan(
  tasks: PlannedTask[],
  executor: TaskExecutor,
  options: { approvals?: ReadonlySet<string>; costLimitMicros: number },
): Promise<RunResult> {
  const approvals = options.approvals ?? new Set<string>();
  const statuses = new Map<string, PlanTaskStatus>(tasks.map((t) => [t.id, 'pending'] as const));
  let cost = 0;

  for (;;) {
    const step = advance(tasks, statuses, approvals);
    for (const id of step.escalate) statuses.set(id, 'cancelled');

    for (const id of step.start) {
      if (cost > options.costLimitMicros) return finish('cost_limit', statuses, [], cost);
      statuses.set(id, 'running');
      const outcome = await executor.run(id);
      cost += outcome.costMicros;
      statuses.set(id, outcome.status);
    }

    const pending = [...statuses.values()].some((s) => s === 'pending');
    const held = awaitingApproval(tasks, statuses, approvals);
    if (cost > options.costLimitMicros) return finish('cost_limit', statuses, [], cost);
    if (held.length > 0) return finish('awaiting_approval', statuses, held, cost);
    if (!pending) {
      const failed = [...statuses.values()].some((s) => s === 'failed' || s === 'cancelled');
      return finish(failed ? 'failed' : 'completed', statuses, [], cost);
    }
    if (step.start.length === 0 && step.escalate.length === 0) return finish('stalled', statuses, [], cost);
  }
}

function finish(stopReason: RunStopReason, statuses: Map<string, PlanTaskStatus>, awaiting: string[], costMicros: number): RunResult {
  return { stopReason, statuses, awaitingApproval: awaiting, costMicros };
}
