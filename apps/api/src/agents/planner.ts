// Planning for the orchestrator (EP-0504). An intent is classified by its declared kind through a fixed table, never by reading its
// text, so instructions inside a request cannot change where it goes. Each plan has one accountable Team Leader for its department.
// A plan is checked by checkPlan before it is saved, and a saved plan is read back through a port.
import { checkPlan, type PlannedTask } from './orchestrator.ts';

export const DEPARTMENTS = ['creative', 'production', 'marketing'] as const;
export type Department = (typeof DEPARTMENTS)[number];

// Known intent kinds and the department that accounts for each. An unknown kind is refused, not guessed.
const INTENT_DEPARTMENT: Readonly<Record<string, Department>> = {
  brief_to_concept: 'creative',
  generate_media: 'production',
  schedule_campaign: 'marketing',
};

export type IntentClassification = { ok: true; department: Department } | { ok: false; reason: 'unknown_intent' };

export function classifyIntent(kind: string): IntentClassification {
  const department = Object.prototype.hasOwnProperty.call(INTENT_DEPARTMENT, kind) ? INTENT_DEPARTMENT[kind] : undefined;
  return department ? { ok: true, department } : { ok: false, reason: 'unknown_intent' };
}

export interface LeaderRoster {
  // Exactly one Team Leader per department. Two leaders or none is an error, so responsibility is never split or missing.
  leaders: ReadonlyArray<{ id: string; department: Department }>;
}

export function assignLeader(department: Department, roster: LeaderRoster): string {
  const matches = roster.leaders.filter((l) => l.department === department);
  if (matches.length !== 1) throw new Error(`department ${department} needs exactly one team leader, found ${matches.length}`);
  return matches[0]!.id;
}

export interface OrchestratedPlan {
  id: string;
  intentKind: string;
  department: Department;
  leaderId: string;
  tasks: PlannedTask[];
}

export interface PlanStore {
  save(plan: OrchestratedPlan): Promise<void>;
  load(id: string): Promise<OrchestratedPlan | null>;
}

// Builds a plan from an intent: classify, assign the leader, check the graph. Refused plans are not saved.
export async function createPlan(
  input: { id: string; intentKind: string; tasks: PlannedTask[] },
  roster: LeaderRoster,
  store: PlanStore,
): Promise<{ ok: true; plan: OrchestratedPlan } | { ok: false; reason: string }> {
  const classification = classifyIntent(input.intentKind);
  if (!classification.ok) return { ok: false, reason: classification.reason };
  const check = checkPlan(input.tasks);
  if (!check.ok) return { ok: false, reason: check.reason };
  const plan: OrchestratedPlan = {
    id: input.id,
    intentKind: input.intentKind,
    department: classification.department,
    leaderId: assignLeader(classification.department, roster),
    tasks: input.tasks,
  };
  await store.save(plan);
  return { ok: true, plan };
}
