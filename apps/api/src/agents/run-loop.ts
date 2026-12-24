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

// Records a held task's approval request and marks its run as waiting on it (the database functions request_agent_approval and
// wait_for_approval). The loop calls each step once per task; a decision is recorded outside the loop and comes back as approvals.
export interface ApprovalGate {
  requestApproval(taskId: string): Promise<string>;
  markWaiting(taskId: string, approvalId: string): Promise<void>;
}

export interface RunResult {
  stopReason: RunStopReason;
  statuses: Map<string, PlanTaskStatus>;
  awaitingApproval: string[];
  costMicros: number;
  approvalRequests: Record<string, string>;
}

export async function runPlan(
  tasks: PlannedTask[],
  executor: TaskExecutor,
  options: { approvals?: ReadonlySet<string>; costLimitMicros: number; gate?: ApprovalGate; approvalRequests?: Record<string, string> },
): Promise<RunResult> {
  const approvals = options.approvals ?? new Set<string>();
  const statuses = new Map<string, PlanTaskStatus>(tasks.map((t) => [t.id, 'pending'] as const));
  const approvalRequests: Record<string, string> = { ...(options.approvalRequests ?? {}) };
  let cost = 0;

  const finish = (stopReason: RunStopReason, awaiting: string[]): RunResult => ({ stopReason, statuses, awaitingApproval: awaiting, costMicros: cost, approvalRequests });

  for (;;) {
    const step = advance(tasks, statuses, approvals);
    for (const id of step.escalate) statuses.set(id, 'cancelled');

    for (const id of step.start) {
      if (cost > options.costLimitMicros) return finish('cost_limit', []);
      statuses.set(id, 'running');
      const outcome = await executor.run(id);
      cost += outcome.costMicros;
      statuses.set(id, outcome.status);
    }

    const pending = [...statuses.values()].some((s) => s === 'pending');
    const held = awaitingApproval(tasks, statuses, approvals);
    if (cost > options.costLimitMicros) return finish('cost_limit', []);
    if (held.length > 0) {
      if (options.gate) {
        for (const id of held) {
          if (approvalRequests[id]) continue;
          const approvalId = await options.gate.requestApproval(id);
          approvalRequests[id] = approvalId;
          await options.gate.markWaiting(id, approvalId);
        }
      }
      return finish('awaiting_approval', held);
    }
    if (!pending) {
      const failed = [...statuses.values()].some((s) => s === 'failed' || s === 'cancelled');
      return finish(failed ? 'failed' : 'completed', []);
    }
    if (step.start.length === 0 && step.escalate.length === 0) return finish('stalled', []);
  }
}

