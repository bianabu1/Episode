import { z } from 'zod';

// Agent task and output envelopes (EP-0502; build guide section 6.2 and 6.3 of the specification).
// These are validation only: no agent executes from them yet. Next actions are typed tasks, never free
// text, so a specialist cannot hand off an arbitrary instruction.

const uuid = z.uuid();
const iso = z.iso.datetime();
const text = (max: number) => z.string().min(1).max(max);
const agentId = z.string().regex(/^[a-z][a-z0-9_]{2,39}$/);

export const TaskEnvelopeSchema = z
  .object({
    task_id: uuid,
    parent_task_id: uuid.nullable(),
    correlation_id: text(120),
    idempotency_key: text(200),
    tenant_id: uuid,
    organization_id: uuid,
    studio_id: uuid.optional(),
    project_id: uuid.optional(),
    campaign_id: uuid.optional(),
    requesting_actor_id: uuid,
    assigned_agent_id: agentId,
    department_id: text(40),
    task_type: text(100),
    priority: z.enum(['low', 'normal', 'high', 'urgent']),
    risk_level: z.enum(['low', 'medium', 'high', 'critical']),
    deadline: iso.nullable(),
    timeout_seconds: z.number().int().positive(),
    input_schema_version: text(40),
    output_schema_version: text(40),
    input_artifact_refs: z.array(text(300)),
    required_context_refs: z.array(text(300)),
    allowed_tool_ids: z.array(text(100)),
    dependency_task_ids: z.array(uuid),
    acceptance_criteria: z.array(text(500)).min(1),
    policy_constraints: z.array(text(300)),
    budget_limit_micros: z.number().int().nonnegative(),
    credit_reservation_id: uuid.optional(),
    attempt: z.number().int().positive(),
    max_attempts: z.number().int().positive(),
    created_at: iso,
    trace_id: text(120),
  })
  .superRefine((task, ctx) => {
    if (task.attempt > task.max_attempts) {
      ctx.addIssue({ code: 'custom', path: ['attempt'], message: 'attempt cannot exceed max_attempts' });
    }
    if (task.dependency_task_ids.includes(task.task_id)) {
      ctx.addIssue({ code: 'custom', path: ['dependency_task_ids'], message: 'a task cannot depend on itself' });
    }
    if (task.parent_task_id === task.task_id) {
      ctx.addIssue({ code: 'custom', path: ['parent_task_id'], message: 'a task cannot be its own parent' });
    }
  });

// A typed follow-on task. The target agent and the input contract are named, not described in prose.
export const TypedNextActionSchema = z.object({
  task_type: text(100),
  target_agent_id: agentId,
  input_schema_version: text(40),
  input_artifact_refs: z.array(text(300)),
});

export const OutputEnvelopeSchema = z
  .object({
    status: z.enum(['completed', 'needs_input', 'blocked', 'failed', 'partial']),
    summary: text(2000),
    structured_output: z.record(z.string(), z.unknown()),
    artifact_refs: z.array(text(300)),
    evidence: z.array(z.object({ kind: text(40), ref: text(300) })),
    assumptions: z.array(text(500)),
    risks: z.array(
      z.object({
        severity: z.enum(['low', 'medium', 'high', 'critical']),
        impact: text(500),
        recommended_mitigation: text(500),
      }),
    ),
    next_actions: z.array(TypedNextActionSchema),
    cost: z.object({
      provider_id: text(100),
      model_id: text(100),
      units: z.number().nonnegative(),
      unit_kind: text(40),
      amount_micros: z.number().int().nonnegative(),
      currency: z.literal('USD'),
      basis: z.enum(['estimated', 'actual']),
    }),
    confidence: z.number().min(0).max(1).nullable(),
    requires_human_approval: z.object({
      required: z.boolean(),
      reason: text(500).nullable(),
    }),
    error: z
      .object({
        code: text(80),
        message: text(500),
        retryable: z.boolean(),
      })
      .nullable(),
  })
  .superRefine((output, ctx) => {
    if (output.status === 'failed' && output.error === null) {
      ctx.addIssue({ code: 'custom', path: ['error'], message: 'a failed output must name its error' });
    }
    if (output.status !== 'failed' && output.error !== null) {
      ctx.addIssue({ code: 'custom', path: ['error'], message: 'only a failed output carries an error' });
    }
    if (output.requires_human_approval.required && output.requires_human_approval.reason === null) {
      ctx.addIssue({ code: 'custom', path: ['requires_human_approval', 'reason'], message: 'an approval request must give its reason' });
    }
  });

export type TaskEnvelope = z.infer<typeof TaskEnvelopeSchema>;
export type OutputEnvelope = z.infer<typeof OutputEnvelopeSchema>;

export function parseTaskEnvelope(input: unknown): TaskEnvelope {
  return TaskEnvelopeSchema.parse(input);
}

export function parseOutputEnvelope(input: unknown): OutputEnvelope {
  return OutputEnvelopeSchema.parse(input);
}
