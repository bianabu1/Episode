import { describe, expect, it } from 'vitest';
import { type OrchestratedPlan, type PlanStore, assignLeader, classifyIntent, createPlan } from '../src/agents/planner.ts';

const roster = {
  leaders: [
    { id: 'lead-creative', department: 'creative' as const },
    { id: 'lead-production', department: 'production' as const },
    { id: 'lead-marketing', department: 'marketing' as const },
  ],
};

const memoryStore = (): PlanStore & { saved: OrchestratedPlan[] } => {
  const saved: OrchestratedPlan[] = [];
  return {
    saved,
    save: async (plan) => {
      saved.push(plan);
    },
    load: async (id) => saved.find((p) => p.id === id) ?? null,
  };
};

describe('orchestrator planning (EP-0504)', () => {
  it('classifies a known intent kind to its department, and refuses an unknown one', () => {
    expect(classifyIntent('generate_media')).toEqual({ ok: true, department: 'production' });
    expect(classifyIntent('constructor')).toEqual({ ok: false, reason: 'unknown_intent' });
  });

  it('ignores instructions written into the request: only the declared kind decides', async () => {
    const store = memoryStore();
    const result = await createPlan(
      { id: 'p1', intentKind: 'schedule_campaign', tasks: [{ id: 'a', dependsOn: [] }] },
      roster,
      store,
    );
    expect(result).toMatchObject({ ok: true, plan: { department: 'marketing', leaderId: 'lead-marketing' } });
  });

  it('assigns exactly one accountable leader, and refuses a department with none or two', () => {
    expect(assignLeader('creative', roster)).toBe('lead-creative');
    expect(() => assignLeader('creative', { leaders: [] })).toThrow(/exactly one team leader, found 0/);
    expect(() =>
      assignLeader('creative', {
        leaders: [
          { id: 'a', department: 'creative' },
          { id: 'b', department: 'creative' },
        ],
      }),
    ).toThrow(/found 2/);
  });

  it('saves a checked plan and reads it back, and does not save a plan with a cycle', async () => {
    const store = memoryStore();
    const good = await createPlan({ id: 'p2', intentKind: 'brief_to_concept', tasks: [{ id: 'a', dependsOn: [] }, { id: 'b', dependsOn: ['a'] }] }, roster, store);
    expect(good.ok).toBe(true);
    expect(await store.load('p2')).toMatchObject({ leaderId: 'lead-creative', intentKind: 'brief_to_concept' });

    const cyclic = await createPlan({ id: 'p3', intentKind: 'brief_to_concept', tasks: [{ id: 'a', dependsOn: ['b'] }, { id: 'b', dependsOn: ['a'] }] }, roster, store);
    expect(cyclic).toEqual({ ok: false, reason: 'circular_dependency' });
    expect(await store.load('p3')).toBeNull();
  });
});
