import { describe, expect, it } from 'vitest';
import { parseOutputEnvelope, parseTaskEnvelope } from '../src/agents/envelopes.ts';

// EP-0502: malformed envelopes are rejected, and next actions are typed tasks, not free text.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const task = {
  task_id: id(1),
  parent_task_id: null,
  correlation_id: 'corr-1',
  idempotency_key: 'idem-1',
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
  allowed_tool_ids: ['read_brief'],
  dependency_task_ids: [],
  acceptance_criteria: ['Brief has a goal and an audience'],
  policy_constraints: [],
  budget_limit_micros: 500000,
  attempt: 1,
  max_attempts: 3,
  created_at: '2026-12-23T10:00:00.000Z',
  trace_id: 'trace-1',
};

const output = {
  status: 'completed',
  summary: 'Drafted the brief.',
  structured_output: { goal: 'Launch' },
  artifact_refs: ['artifact:brief-1'],
  evidence: [{ kind: 'validation', ref: 'schema:out.v1' }],
  assumptions: [],
  risks: [],
  next_actions: [],
  cost: { provider_id: 'anthropic', model_id: 'm', units: 120, unit_kind: 'output_token', amount_micros: 3000, currency: 'USD', basis: 'actual' },
  confidence: 0.8,
  requires_human_approval: { required: false, reason: null },
  error: null,
};

describe('task envelope (EP-0502)', () => {
  it('accepts a complete task', () => {
    expect(parseTaskEnvelope(task).task_id).toBe(id(1));
  });

  it('rejects a missing field, a bad enum, and an empty acceptance list', () => {
    const { trace_id: _omitted, ...missingTrace } = task;
    expect(() => parseTaskEnvelope(missingTrace)).toThrow();
    expect(() => parseTaskEnvelope({ ...task, priority: 'asap' })).toThrow();
    expect(() => parseTaskEnvelope({ ...task, acceptance_criteria: [] })).toThrow();
  });

  it('rejects an attempt beyond max_attempts, and a task that depends on itself', () => {
    expect(() => parseTaskEnvelope({ ...task, attempt: 4, max_attempts: 3 })).toThrow(/max_attempts/);
    expect(() => parseTaskEnvelope({ ...task, dependency_task_ids: [id(1)] })).toThrow(/depend on itself/);
  });

  it('rejects a malformed agent id', () => {
    expect(() => parseTaskEnvelope({ ...task, assigned_agent_id: 'Brief Writer!' })).toThrow();
  });
});

describe('output envelope (EP-0502)', () => {
  it('accepts a completed output with typed next actions', () => {
    const parsed = parseOutputEnvelope({
      ...output,
      next_actions: [{ task_type: 'review_brief', target_agent_id: 'brief_reviewer', input_schema_version: 'in.v1', input_artifact_refs: ['artifact:brief-1'] }],
    });
    expect(parsed.status).toBe('completed');
  });

  it('rejects a next action written as free text', () => {
    expect(() => parseOutputEnvelope({ ...output, next_actions: ['please also email the client'] })).toThrow();
  });

  it('requires an error for a failed output, and forbids one otherwise', () => {
    expect(() => parseOutputEnvelope({ ...output, status: 'failed', error: null })).toThrow(/must name its error/);
    expect(() => parseOutputEnvelope({ ...output, error: { code: 'x', message: 'y', retryable: false } })).toThrow(/only a failed/);
    expect(
      parseOutputEnvelope({ ...output, status: 'failed', error: { code: 'provider_timeout', message: 'timed out', retryable: true } }).status,
    ).toBe('failed');
  });

  it('requires a reason when human approval is requested, and only USD cost', () => {
    expect(() => parseOutputEnvelope({ ...output, requires_human_approval: { required: true, reason: null } })).toThrow(/must give its reason/);
    expect(() => parseOutputEnvelope({ ...output, cost: { ...output.cost, currency: 'EUR' } })).toThrow();
  });
});
