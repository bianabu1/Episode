import { describe, expect, it } from 'vitest';
import { type PlanTaskStatus, type PlannedTask, advance, awaitingApproval } from '../src/agents/orchestrator.ts';

// EP-0508 in the orchestrator: a task that needs approval is held until its approval is recorded, and is listed as awaiting it.

const plan: PlannedTask[] = [
  { id: 'research', dependsOn: [] },
  { id: 'publish', dependsOn: ['research'], requiresApproval: true },
];

describe('orchestrator approval wait (EP-0508)', () => {
  const statuses = (entries: Record<string, PlanTaskStatus>) => new Map(Object.entries(entries)) as ReadonlyMap<string, PlanTaskStatus>;

  it('holds a ready task that needs approval, and reports it as awaiting approval', () => {
    const state = statuses({ research: 'completed', publish: 'pending' });
    expect(advance(plan, state, new Set()).start).toEqual([]);
    expect(awaitingApproval(plan, state, new Set())).toEqual(['publish']);
  });

  it('starts the task once its approval is recorded, and not before its dependencies complete', () => {
    const state = statuses({ research: 'completed', publish: 'pending' });
    expect(advance(plan, state, new Set(['publish'])).start).toEqual(['publish']);
    expect(awaitingApproval(plan, state, new Set(['publish']))).toEqual([]);
    expect(awaitingApproval(plan, statuses({ research: 'running', publish: 'pending' }), new Set())).toEqual([]);
  });

  it('keeps the old behaviour when no approvals are passed', () => {
    expect(advance(plan, statuses({ research: 'completed', publish: 'pending' })).start).toEqual(['publish']);
  });
});
