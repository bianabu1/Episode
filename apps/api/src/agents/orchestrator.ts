// Orchestrator graph logic (EP-0504). A plan is a set of tasks with dependencies. Circular and unknown
// dependencies are refused at plan time. A task starts only when every dependency has completed, and a task
// whose dependency failed or was cancelled is escalated rather than started. Policy and approval checks
// remain in the policy engine (EP-0507) and approval gates (EP-0508); the orchestrator cannot override them.

export type PlanTaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface PlannedTask {
  id: string;
  dependsOn: string[];
  // A task that needs a human approval (EP-0508) does not start until the approval is recorded.
  requiresApproval?: boolean;
}

export type PlanCheck = { ok: true } | { ok: false; reason: 'unknown_dependency' | 'circular_dependency'; detail: string[] };

export function checkPlan(tasks: PlannedTask[]): PlanCheck {
  const ids = new Set(tasks.map((t) => t.id));
  if (ids.size !== tasks.length) return { ok: false, reason: 'unknown_dependency', detail: ['duplicate task id'] };
  for (const task of tasks) {
    const unknown = task.dependsOn.filter((dep) => !ids.has(dep));
    if (unknown.length > 0) return { ok: false, reason: 'unknown_dependency', detail: [`${task.id} -> ${unknown.join(', ')}`] };
  }

  // Depth-first search with three colours: a grey node reached again means a cycle.
  const edges = new Map(tasks.map((t) => [t.id, t.dependsOn] as const));
  const colour = new Map<string, 'white' | 'grey' | 'black'>([...ids].map((id) => [id, 'white'] as const));
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    colour.set(id, 'grey');
    stack.push(id);
    for (const dep of edges.get(id) ?? []) {
      if (colour.get(dep) === 'grey') return [...stack.slice(stack.indexOf(dep)), dep];
      if (colour.get(dep) === 'white') {
        const cycle = visit(dep);
        if (cycle) return cycle;
      }
    }
    stack.pop();
    colour.set(id, 'black');
    return null;
  };
  for (const id of ids) {
    if (colour.get(id) === 'white') {
      const cycle = visit(id);
      if (cycle) return { ok: false, reason: 'circular_dependency', detail: cycle };
    }
  }
  return { ok: true };
}

export interface Advance {
  start: string[]; // pending tasks whose dependencies have all completed
  escalate: string[]; // pending tasks with a failed or cancelled dependency
  waiting: string[]; // pending tasks still waiting on a running or pending dependency
}

// Decides what happens next for each task. Only tasks that are pending are considered; a running task
// is never started again. When approvals are given, a ready task that needs approval is held back until
// its id is in the approved set, and it is reported by awaitingApproval rather than started.
export function advance(tasks: PlannedTask[], statuses: ReadonlyMap<string, PlanTaskStatus>, approvals?: ReadonlySet<string>): Advance {
  const result: Advance = { start: [], escalate: [], waiting: [] };
  for (const task of tasks) {
    if (statuses.get(task.id) !== 'pending') continue;
    const depStatuses = task.dependsOn.map((dep) => statuses.get(dep));
    if (depStatuses.some((s) => s === 'failed' || s === 'cancelled')) {
      result.escalate.push(task.id);
    } else if (depStatuses.every((s) => s === 'completed')) {
      if (approvals && needsHold(task, approvals)) continue;
      result.start.push(task.id);
    } else {
      result.waiting.push(task.id);
    }
  }
  return result;
}

function needsHold(task: PlannedTask, approvals: ReadonlySet<string>): boolean {
  return task.requiresApproval === true && !approvals.has(task.id);
}

// Ready tasks that need a human approval which has not been recorded yet.
export function awaitingApproval(tasks: PlannedTask[], statuses: ReadonlyMap<string, PlanTaskStatus>, approvals: ReadonlySet<string>): string[] {
  return tasks
    .filter((task) => statuses.get(task.id) === 'pending')
    .filter((task) => task.dependsOn.every((dep) => statuses.get(dep) === 'completed'))
    .filter((task) => needsHold(task, approvals))
    .map((task) => task.id);
}
