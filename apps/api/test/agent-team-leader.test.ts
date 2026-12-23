import { describe, expect, it } from 'vitest';
import { nextAttempt, reviewOutput, type ChangeRequest } from '../src/agents/team-leader.ts';
import { parseOutputEnvelope, parseTaskEnvelope, type OutputEnvelope, type TaskEnvelope } from '../src/agents/envelopes.ts';

// EP-0505: a Team Leader can reject output with a typed change request, and the specialist re-runs with the
// history attached. Exhausted attempts escalate.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function task(attempt: number, maxAttempts = 3): TaskEnvelope {
  return parseTaskEnvelope({
    task_id: id(1),
    parent_task_id: null,
    correlation_id: 'c',
    idempotency_key: 'k',
    tenant_id: id(2),
    organization_id: id(2),
    requesting_actor_id: id(3),
    assigned_agent_id: 'brief_writer',
    department_id: 'creative',
    task_type: 'draft_brief',
    priority: 'normal',
    risk_level: 'low',
    deadline: null,
    timeout_seconds: 120,
    input_schema_version: 'in.v1',
    output_schema_version: 'out.v1',
    input_artifact_refs: [],
    required_context_refs: [],
    allowed_tool_ids: [],
    dependency_task_ids: [],
    acceptance_criteria: ['Has a goal'],
    policy_constraints: [],
    budget_limit_micros: 0,
    attempt,
    max_attempts: maxAttempts,
    created_at: '2026-12-23T10:00:00.000Z',
    trace_id: 't',
  });
}

function output(status: OutputEnvelope['status'] = 'completed'): OutputEnvelope {
  return parseOutputEnvelope({
    status,
    summary: 's',
    structured_output: {},
    artifact_refs: [],
    evidence: [],
    assumptions: [],
    risks: [],
    next_actions: [],
    cost: { provider_id: 'p', model_id: 'm', units: 1, unit_kind: 'output_token', amount_micros: 0, currency: 'USD', basis: 'actual' },
    confidence: null,
    requires_human_approval: { required: false, reason: null },
    error: null,
  });
}

describe('team leader review (EP-0505)', () => {
  it('accepts a completed output the leader accepts', () => {
    expect(reviewOutput(task(1), output(), { accepted: true, unmet_criteria: [] })).toEqual({ decision: 'accept' });
  });

  it('rejects with a typed change request naming each unmet criterion', () => {
    const decision = reviewOutput(task(1), output(), { accepted: false, unmet_criteria: ['No audience named'] });
    expect(decision.decision).toBe('revise');
    if (decision.decision === 'revise') {
      expect(decision.change_request).toMatchObject({ kind: 'change_request', attempt: 1, reasons: ['No audience named'] });
      expect(decision.change_request.requested_changes.length).toBe(1);
    }
  });

  it('sends back an output that did not complete, even when no criterion is named', () => {
    const decision = reviewOutput(task(1), output('needs_input'), { accepted: false, unmet_criteria: [] });
    expect(decision).toMatchObject({ decision: 'revise', change_request: { reasons: ['output status is needs_input'] } });
  });

  it('escalates when the attempts are used up', () => {
    const history: ChangeRequest[] = [];
    expect(reviewOutput(task(3, 3), output(), { accepted: false, unmet_criteria: ['still wrong'] }, history)).toEqual({
      decision: 'escalate',
      reason: 'attempts_exhausted',
      history,
    });
  });

  it('refuses an acceptance with unmet criteria, and a rejection with no reason', () => {
    expect(() => reviewOutput(task(1), output(), { accepted: true, unmet_criteria: ['x'] })).toThrow(/cannot accept/);
    expect(() => reviewOutput(task(1), output('partial'), { accepted: false, unmet_criteria: [] })).not.toThrow();
    expect(() => reviewOutput(task(1), output('completed'), { accepted: false, unmet_criteria: [] })).toThrow(/at least one reason/);
  });

  it('re-runs with the next attempt number and the full history attached', () => {
    const history: ChangeRequest[] = [
      { kind: 'change_request', task_id: id(1), attempt: 1, reasons: ['no goal'], requested_changes: ['add a goal'] },
    ];
    const rerun = nextAttempt(task(1), history);
    expect(rerun.task.attempt).toBe(2);
    expect(rerun.revision_history).toEqual(history);
  });

  it('will not re-run past the last attempt', () => {
    expect(() => nextAttempt(task(3, 3), [])).toThrow(/no attempts left/);
  });
});
