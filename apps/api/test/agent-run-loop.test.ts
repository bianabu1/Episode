import { describe, expect, it } from 'vitest';
import { type TaskExecutor, runPlan } from '../src/agents/run-loop.ts';
import type { PlannedTask } from '../src/agents/orchestrator.ts';

const plan: PlannedTask[] = [
  { id: 'brief', dependsOn: [] },
  { id: 'draft', dependsOn: ['brief'] },
  { id: 'publish', dependsOn: ['draft'], requiresApproval: true },
];

const executor = (cost = 10, failing: string[] = []): TaskExecutor & { ran: string[] } => {
  const ran: string[] = [];
  return {
    ran,
    run: async (id) => {
      ran.push(id);
      return { status: failing.includes(id) ? 'failed' : 'completed', costMicros: cost };
    },
  };
};

describe('agent run loop (EP-0505, EP-0506)', () => {
  it('runs tasks in dependency order and pauses before a task that needs approval', async () => {
    const exec = executor();
    const result = await runPlan(plan, exec, { costLimitMicros: 1000 });
    expect(exec.ran).toEqual(['brief', 'draft']);
    expect(result.stopReason).toBe('awaiting_approval');
    expect(result.awaitingApproval).toEqual(['publish']);
  });

  it('runs the approved task once approval is recorded, then completes', async () => {
    const exec = executor();
    const result = await runPlan(plan, exec, { approvals: new Set(['publish']), costLimitMicros: 1000 });
    expect(exec.ran).toEqual(['brief', 'draft', 'publish']);
    expect(result.stopReason).toBe('completed');
  });

  it('escalates tasks downstream of a failure and does not run them', async () => {
    const exec = executor(10, ['brief']);
    const result = await runPlan(plan, exec, { approvals: new Set(['publish']), costLimitMicros: 1000 });
    expect(exec.ran).toEqual(['brief']);
    expect(result.statuses.get('draft')).toBe('cancelled');
    expect(result.stopReason).toBe('failed');
  });

  it('stops when the cost limit is passed, before starting more work', async () => {
    const exec = executor(600);
    const result = await runPlan(plan, exec, { approvals: new Set(['publish']), costLimitMicros: 500 });
    expect(exec.ran).toEqual(['brief']);
    expect(result.statuses.get('publish')).toBe('pending');
  });
});
