// Human assurance schedule (EP-1214, guide section 13). Some checks need a person on a fixed rhythm: the access review, the Red
// Team, the restore drill and the policy review. The schedule says which is due, from the last time it was done. A missed
// review is overdue and is shown as overdue, never as done.

export interface AssuranceTask {
  id: string;
  everyDays: number;
  lastDoneOn: string | null; // ISO date
}

export type DueState = 'not_yet_done' | 'due' | 'overdue' | 'ok';

export function dueState(task: AssuranceTask, today: string): { state: DueState; dueOn: string | null } {
  if (task.lastDoneOn === null) return { state: 'not_yet_done', dueOn: null };
  const last = Date.parse(task.lastDoneOn);
  const now = Date.parse(today);
  const dueOn = new Date(last + task.everyDays * 86_400_000).toISOString().slice(0, 10);
  const days = (now - last) / 86_400_000;
  if (days > task.everyDays + 7) return { state: 'overdue', dueOn };
  if (days >= task.everyDays) return { state: 'due', dueOn };
  return { state: 'ok', dueOn };
}

export function scheduleReport(tasks: readonly AssuranceTask[], today: string): Array<{ id: string; state: DueState; dueOn: string | null }> {
  return tasks.map((t) => ({ id: t.id, ...dueState(t, today) }));
}
