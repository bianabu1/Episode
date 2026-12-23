import { describe, expect, it } from 'vitest';
import { canTransition, transition, type AgentState } from '../src/agents/state-machine.ts';

// EP-0503: illegal transitions are rejected and logged; availability is not completion.

function run(path: AgentState[]) {
  let result = transition(path[0]!, path[1]!);
  for (let i = 2; i < path.length; i++) {
    if (!result.ok) return result;
    result = transition(result.state, path[i]!, result.log);
  }
  return result;
}

describe('agent state machine (EP-0503)', () => {
  it('runs the normal path from registration to completion', () => {
    const result = run(['REGISTERED', 'AVAILABLE', 'ASSIGNED', 'RUNNING', 'COMPLETED']);
    expect(result.ok).toBe(true);
    expect(result.state).toBe('COMPLETED');
    expect(result.log.every((entry) => entry.accepted)).toBe(true);
  });

  it('rejects completion from AVAILABLE or ASSIGNED: being available is not being done', () => {
    expect(canTransition('AVAILABLE', 'COMPLETED')).toBe(false);
    expect(canTransition('ASSIGNED', 'COMPLETED')).toBe(false);
  });

  it('logs a rejected transition and leaves the state unchanged', () => {
    const rejected = transition('COMPLETED', 'RUNNING');
    expect(rejected).toMatchObject({ ok: false, state: 'COMPLETED', reason: 'illegal_transition' });
    expect(rejected.log).toEqual([{ from: 'COMPLETED', to: 'RUNNING', accepted: false }]);
  });

  it('keeps the rejected attempt in the history of a longer run', () => {
    const first = transition('RUNNING', 'COMPLETED');
    const second = transition(first.state, 'RUNNING', first.log);
    expect(second.ok).toBe(false);
    expect(second.log.map((entry) => entry.accepted)).toEqual([true, false]);
  });

  it('treats completed, failed and cancelled as terminal', () => {
    for (const terminal of ['COMPLETED', 'FAILED', 'CANCELLED'] as const) {
      expect(canTransition(terminal, 'RUNNING')).toBe(false);
      expect(canTransition(terminal, 'AVAILABLE')).toBe(false);
    }
  });

  it('pauses for a tool, dependency or approval and resumes', () => {
    expect(run(['RUNNING', 'WAITING_APPROVAL', 'RUNNING']).ok).toBe(true);
    expect(run(['RUNNING', 'WAITING_TOOL', 'RUNNING']).ok).toBe(true);
    expect(run(['RUNNING', 'WAITING_DEPENDENCY', 'ASSIGNED']).ok).toBe(true);
  });

  it('cancels only through CANCEL_REQUESTED', () => {
    expect(canTransition('RUNNING', 'CANCELLED')).toBe(false);
    expect(run(['RUNNING', 'CANCEL_REQUESTED', 'CANCELLED']).ok).toBe(true);
  });

  it('disables and re-enables an agent, and never runs a disabled one', () => {
    expect(canTransition('DISABLED', 'RUNNING')).toBe(false);
    expect(run(['AVAILABLE', 'DISABLED', 'AVAILABLE']).ok).toBe(true);
  });
});
