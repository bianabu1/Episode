import { describe, expect, it } from 'vitest';
import { selectScenario, summarizeChecklist, type OnboardingFacts } from '../src/onboarding/checklist.ts';

const HOUR = 60 * 60 * 1000;
const created = new Date('2025-01-01T00:00:00Z');

const facts = (overrides: Partial<OnboardingFacts> = {}): OnboardingFacts => ({
  orgCreatedAt: created,
  workspaceKind: 'direct_brand',
  memberCount: 1,
  latestMemberAt: null,
  brandProfileAt: null,
  firstAccountAt: null,
  accountCreatedAt: null,
  briefAt: null,
  campaignAt: null,
  approvedAt: null,
  ...overrides,
});

describe('onboarding checklist (EP-0315)', () => {
  it('flags a stall at exactly the configured threshold, not before', () => {
    const base = { facts: facts(), accountScoped: false, stallHours: 48 };
    const atThreshold = new Date(created.getTime() + 48 * HOUR);
    const justBefore = new Date(created.getTime() + 48 * HOUR - 1);
    expect(summarizeChecklist({ ...base, now: atThreshold }).stalled).toBe(true);
    expect(summarizeChecklist({ ...base, now: justBefore }).stalled).toBe(false);
  });

  it('never flags a stall once every step is complete', () => {
    const done = facts({
      brandProfileAt: created,
      campaignAt: created,
      approvedAt: created,
    });
    const result = summarizeChecklist({
      facts: done,
      accountScoped: false,
      now: new Date(created.getTime() + 999 * HOUR),
      stallHours: 48,
    });
    expect(result.nextStepId).toBeNull();
    expect(result.stalled).toBe(false);
  });

  it('resets the stall clock when a step completes', () => {
    const recent = new Date(created.getTime() + 100 * HOUR);
    const result = summarizeChecklist({
      facts: facts({ brandProfileAt: recent }),
      accountScoped: false,
      now: new Date(created.getTime() + 110 * HOUR),
      stallHours: 48,
    });
    expect(result.lastActivityAt.getTime()).toBe(recent.getTime());
    expect(result.stalled).toBe(false);
  });

  it('keeps direct brands and agencies on separate step lists', () => {
    expect(
      selectScenario({
        workspaceKind: 'direct_brand',
        memberCount: 1,
        accountScoped: false,
      })
    ).toBe('B1');
    expect(
      selectScenario({
        workspaceKind: 'direct_brand',
        memberCount: 2,
        accountScoped: false,
      })
    ).toBe('B2');
    expect(
      selectScenario({
        workspaceKind: 'agency',
        memberCount: 1,
        accountScoped: false,
      })
    ).toBe('C1');
    expect(
      selectScenario({
        workspaceKind: 'agency',
        memberCount: 3,
        accountScoped: false,
      })
    ).toBe('C2');
    expect(
      selectScenario({
        workspaceKind: 'agency',
        memberCount: 1,
        accountScoped: true,
      })
    ).toBe('C5a');
  });

  it('never returns agency steps for a direct brand', () => {
    const result = summarizeChecklist({
      facts: facts(),
      accountScoped: false,
      now: created,
      stallHours: 48,
    });
    expect(result.steps.map((s) => s.id)).not.toContain('first_account');
    expect(result.steps.map((s) => s.id)).not.toContain('first_brief');
  });

  it('marks team_member complete from member count without inventing a timestamp', () => {
    const result = summarizeChecklist({
      facts: facts({ memberCount: 2, workspaceKind: 'direct_brand' }),
      accountScoped: false,
      now: created,
      stallHours: 48,
    });
    const team = result.steps.find((s) => s.id === 'team_member');
    expect(team).toEqual({
      id: 'team_member',
      complete: true,
      completedAt: null,
    });
  });
});
