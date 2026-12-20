// Pure onboarding checklist logic (EP-0315, ADR 0041). No I/O: callers pass facts
// read from get_onboarding_facts and the current time.

export type WorkspaceKind = 'agency' | 'direct_brand';
export type ScenarioId = 'B1' | 'B2' | 'C1' | 'C2' | 'C5a';
export type StepId =
  'brand_profile' | 'team_member' | 'first_account' | 'first_brief' | 'first_campaign' | 'first_approval';

export interface OnboardingFacts {
  orgCreatedAt: Date;
  workspaceKind: WorkspaceKind;
  memberCount: number;
  latestMemberAt: Date | null;
  brandProfileAt: Date | null;
  firstAccountAt: Date | null;
  accountCreatedAt: Date | null;
  briefAt: Date | null;
  campaignAt: Date | null;
  approvedAt: Date | null;
}

export interface ChecklistStep {
  id: StepId;
  complete: boolean;
  completedAt: Date | null;
}

export interface Checklist {
  scenario: ScenarioId;
  scope: 'organization' | 'account';
  steps: ChecklistStep[];
  completed: number;
  total: number;
  nextStepId: StepId | null;
  stalled: boolean;
  lastActivityAt: Date;
}

// Only the scenario's own steps are returned, so a direct brand never sees agency concepts.
const SCENARIO_STEPS: Record<ScenarioId, readonly StepId[]> = {
  B1: ['brand_profile', 'first_campaign', 'first_approval'],
  B2: ['brand_profile', 'team_member', 'first_campaign', 'first_approval'],
  C1: ['first_account', 'brand_profile', 'first_brief', 'first_campaign', 'first_approval'],
  C2: ['first_account', 'brand_profile', 'team_member', 'first_brief', 'first_campaign', 'first_approval'],
  // Account scope has no approval step: client_grants has no foreign key to client_accounts.
  C5a: ['first_brief', 'first_campaign'],
};

export function selectScenario(input: {
  workspaceKind: WorkspaceKind;
  memberCount: number;
  accountScoped: boolean;
}): ScenarioId {
  if (input.accountScoped) return 'C5a';
  const team = input.memberCount >= 2;
  return input.workspaceKind === 'agency' ? (team ? 'C2' : 'C1') : team ? 'B2' : 'B1';
}

// Step completion is derived from facts. Team invitations have no timestamp,
// so team_member is a done flag with no completedAt.
function completionOf(id: StepId, facts: OnboardingFacts): { complete: boolean; completedAt: Date | null } {
  const at = (value: Date | null) => ({
    complete: value !== null,
    completedAt: value,
  });
  switch (id) {
    case 'brand_profile':
      return at(facts.brandProfileAt);
    case 'team_member':
      return { complete: facts.memberCount >= 2, completedAt: null };
    case 'first_account':
      return at(facts.firstAccountAt);
    case 'first_brief':
      return at(facts.briefAt);
    case 'first_campaign':
      return at(facts.campaignAt);
    case 'first_approval':
      return at(facts.approvedAt);
  }
}

export function summarizeChecklist(input: {
  facts: OnboardingFacts;
  accountScoped: boolean;
  now: Date;
  stallHours: number;
}): Checklist {
  const { facts, accountScoped, now, stallHours } = input;
  const scenario = selectScenario({
    workspaceKind: facts.workspaceKind,
    memberCount: facts.memberCount,
    accountScoped,
  });

  const steps = SCENARIO_STEPS[scenario].map((id) => ({
    id,
    ...completionOf(id, facts),
  }));
  const completed = steps.filter((step) => step.complete).length;
  const nextStepId = steps.find((step) => !step.complete)?.id ?? null;

  // Activity is the latest of the baseline, any completed step, and the latest member join.
  const baseline = accountScoped ? facts.accountCreatedAt : facts.orgCreatedAt;
  const candidates = [baseline, facts.latestMemberAt, ...steps.map((step) => step.completedAt)];
  const lastActivityAt = new Date(
    Math.max(...candidates.filter((value): value is Date => value !== null).map((value) => value.getTime()))
  );

  const incomplete = nextStepId !== null;
  const stalled = incomplete && now.getTime() - lastActivityAt.getTime() >= stallHours * 60 * 60 * 1000;

  return {
    scenario,
    scope: accountScoped ? 'account' : 'organization',
    steps,
    completed,
    total: steps.length,
    nextStepId,
    stalled,
    lastActivityAt,
  };
}
