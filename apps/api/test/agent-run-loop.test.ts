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

  it('files one approval request for a held task and marks its run waiting on it', async () => {
    const requested: string[] = [];
    const waiting: Array<[string, string]> = [];
    const gate = {
      requestApproval: async (id: string) => {
        requested.push(id);
        return `approval-${id}`;
      },
      markWaiting: async (id: string, approvalId: string) => {
        waiting.push([id, approvalId]);
      },
    };
    const result = await runPlan(plan, executor(), { costLimitMicros: 1000, gate });
    expect(result.stopReason).toBe('awaiting_approval');
    expect(requested).toEqual(['publish']);
    expect(waiting).toEqual([['publish', 'approval-publish']]);
    expect(result.approvalRequests).toEqual({ publish: 'approval-publish' });
  });

  it('does not file a second request when the loop runs again, and completes after the decision', async () => {
    let requests = 0;
    const gate = {
      requestApproval: async () => {
        requests += 1;
        return 'approval-1';
      },
      markWaiting: async () => undefined,
    };
    const first = await runPlan(plan, executor(), { costLimitMicros: 1000, gate });
    const second = await runPlan(plan, executor(), {
      costLimitMicros: 1000,
      gate,
      approvals: new Set(['publish']),
      approvalRequests: first.approvalRequests,
    });
    expect(requests).toBe(1);
    expect(second.stopReason).toBe('completed');
  });
});
