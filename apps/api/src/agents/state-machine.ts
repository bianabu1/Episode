// Agent task state machine (EP-0503). Pure transition rules: the same edges will be enforced by the
// database once execution records exist (EP-0509). Every attempt is logged, accepted or not, so an
// illegal transition is visible rather than silently dropped.

export const AGENT_STATES = [
  'REGISTERED',
  'AVAILABLE',
  'ASSIGNED',
  'RUNNING',
  'WAITING_TOOL',
  'WAITING_DEPENDENCY',
  'WAITING_APPROVAL',
  'COMPLETED',
  'RETRY_PENDING',
  'BLOCKED',
  'FAILED',
  'CANCEL_REQUESTED',
  'CANCELLED',
  'DISABLED',
] as const;
export type AgentState = (typeof AGENT_STATES)[number];

// Allowed next states. A state missing from this map (COMPLETED, FAILED, CANCELLED) is terminal.
// COMPLETED is reachable only from RUNNING, so being available or assigned never counts as done.
const EDGES: Partial<Record<AgentState, readonly AgentState[]>> = {
  REGISTERED: ['AVAILABLE', 'DISABLED'],
  AVAILABLE: ['ASSIGNED', 'DISABLED'],
  ASSIGNED: ['RUNNING', 'WAITING_DEPENDENCY', 'CANCEL_REQUESTED'],
  RUNNING: ['WAITING_TOOL', 'WAITING_DEPENDENCY', 'WAITING_APPROVAL', 'COMPLETED', 'RETRY_PENDING', 'BLOCKED', 'FAILED', 'CANCEL_REQUESTED'],
  WAITING_TOOL: ['RUNNING', 'FAILED', 'CANCEL_REQUESTED'],
  WAITING_DEPENDENCY: ['ASSIGNED', 'RUNNING', 'BLOCKED', 'CANCEL_REQUESTED'],
  WAITING_APPROVAL: ['RUNNING', 'BLOCKED', 'FAILED', 'CANCEL_REQUESTED'],
  RETRY_PENDING: ['ASSIGNED', 'FAILED', 'CANCEL_REQUESTED'],
  BLOCKED: ['ASSIGNED', 'CANCEL_REQUESTED'],
  CANCEL_REQUESTED: ['CANCELLED'],
  DISABLED: ['AVAILABLE'],
};

export function canTransition(from: AgentState, to: AgentState): boolean {
  return (EDGES[from] ?? []).includes(to);
}

export interface TransitionLogEntry {
  from: AgentState;
  to: AgentState;
  accepted: boolean;
}

export type TransitionResult =
  | { ok: true; state: AgentState; log: TransitionLogEntry[] }
  | { ok: false; state: AgentState; reason: 'illegal_transition'; log: TransitionLogEntry[] };

// Applies one transition. The log is the full history of attempts, including rejected ones.
export function transition(current: AgentState, to: AgentState, log: TransitionLogEntry[] = []): TransitionResult {
  const accepted = canTransition(current, to);
  const entry: TransitionLogEntry = { from: current, to, accepted };
  const history = [...log, entry];
  if (!accepted) return { ok: false, state: current, reason: 'illegal_transition', log: history };
  return { ok: true, state: to, log: history };
}
