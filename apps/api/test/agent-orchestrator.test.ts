import { describe, expect, it } from 'vitest';
import { advance, checkPlan, type PlanTaskStatus, type PlannedTask } from '../src/agents/orchestrator.ts';

// EP-0504: a task whose dependency has not completed never starts; circular dependencies are caught at plan time.

const plan: PlannedTask[] = [
  { id: 'brief', dependsOn: [] },
  { id: 'draft', dependsOn: ['brief'] },
  { id: 'review', dependsOn: ['draft'] },
];

describe('orchestrator plan checks (EP-0504)', () => {
  it('accepts an acyclic plan with known dependencies', () => {
    expect(checkPlan(plan)).toEqual({ ok: true });
  });

  it('detects a circular dependency at plan time and names the cycle', () => {
    const cyclic: PlannedTask[] = [
      { id: 'a', dependsOn: ['c'] },
      { id: 'b', dependsOn: ['a'] },
      { id: 'c', dependsOn: ['b'] },
    ];
    const result = checkPlan(cyclic);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('circular_dependency');
      expect(result.detail.length).toBeGreaterThan(1);
    }
  });

  it('detects a self-dependency as a cycle', () => {
    expect(checkPlan([{ id: 'a', dependsOn: ['a'] }])).toMatchObject({ ok: false, reason: 'circular_dependency' });
  });

  it('refuses a dependency on a task that is not in the plan, and duplicate ids', () => {
    expect(checkPlan([{ id: 'a', dependsOn: ['ghost'] }])).toMatchObject({ ok: false, reason: 'unknown_dependency' });
    expect(checkPlan([{ id: 'a', dependsOn: [] }, { id: 'a', dependsOn: [] }])).toMatchObject({ ok: false, reason: 'unknown_dependency' });
  });
});

describe('orchestrator advance (EP-0504)', () => {
  const statuses = (entries: Record<string, PlanTaskStatus>) => new Map(Object.entries(entries));

  it('starts only the task whose dependencies have all completed', () => {
    const result = advance(plan, statuses({ brief: 'pending', draft: 'pending', review: 'pending' }));
    expect(result.start).toEqual(['brief']);
    expect(result.waiting).toEqual(['draft', 'review']);
  });

  it('never starts a task while a dependency is still running', () => {
    const result = advance(plan, statuses({ brief: 'running', draft: 'pending', review: 'pending' }));
    expect(result.start).toEqual([]);
    expect(result.waiting).toEqual(['draft', 'review']);
  });

  it('advances the graph as results arrive', () => {
    const result = advance(plan, statuses({ brief: 'completed', draft: 'pending', review: 'pending' }));
    expect(result.start).toEqual(['draft']);
  });

  it('escalates a task whose dependency failed, rather than starting it', () => {
    const result = advance(plan, statuses({ brief: 'failed', draft: 'pending', review: 'pending' }));
    expect(result.escalate).toEqual(['draft']);
    expect(result.start).toEqual([]);
  });

  it('does not touch tasks that are already running or done', () => {
    const result = advance(plan, statuses({ brief: 'completed', draft: 'running', review: 'completed' }));
    expect(result.start).toEqual([]);
    expect(result.escalate).toEqual([]);
    expect(result.waiting).toEqual([]);
  });
});
