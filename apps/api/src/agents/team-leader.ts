import { z } from 'zod';
import type { OutputEnvelope, TaskEnvelope } from './envelopes.ts';

// Team Leader review (EP-0505). The leader's judgment arrives as an explicit review record (which criteria
// are unmet), so the decision is deterministic. A rejection is a typed change request, never free text, and
// a re-run carries the full history of requests. When attempts run out, the task escalates.

export const ChangeRequestSchema = z.object({
  kind: z.literal('change_request'),
  task_id: z.uuid(),
  attempt: z.number().int().positive(),
  reasons: z.array(z.string().min(1).max(500)).min(1),
  requested_changes: z.array(z.string().min(1).max(500)).min(1),
});
export type ChangeRequest = z.infer<typeof ChangeRequestSchema>;

export const LeaderReviewSchema = z.object({
  accepted: z.boolean(),
  unmet_criteria: z.array(z.string().min(1).max(500)),
});
export type LeaderReview = z.infer<typeof LeaderReviewSchema>;

export type ReviewDecision =
  | { decision: 'accept' }
  | { decision: 'revise'; change_request: ChangeRequest }
  | { decision: 'escalate'; reason: 'attempts_exhausted'; history: ChangeRequest[] };

export function reviewOutput(task: TaskEnvelope, output: OutputEnvelope, review: LeaderReview, history: ChangeRequest[] = []): ReviewDecision {
  const parsedReview = LeaderReviewSchema.parse(review);
  if (parsedReview.accepted && parsedReview.unmet_criteria.length > 0) {
    throw new Error('a review cannot accept while criteria are unmet');
  }
  if (parsedReview.accepted && output.status === 'completed') return { decision: 'accept' };

  // A specialist that did not complete (needs input, blocked, failed, partial) is always sent back, with
  // the reason stated, unless it cannot be retried.
  const reasons = [
    ...parsedReview.unmet_criteria,
    ...(output.status !== 'completed' ? [`output status is ${output.status}`] : []),
  ];
  if (reasons.length === 0) throw new Error('a rejection must state at least one reason');

  if (task.attempt >= task.max_attempts) {
    return { decision: 'escalate', reason: 'attempts_exhausted', history };
  }
  const changeRequest = ChangeRequestSchema.parse({
    kind: 'change_request',
    task_id: task.task_id,
    attempt: task.attempt,
    reasons,
    requested_changes: reasons.map((reason) => `address: ${reason}`),
  });
  return { decision: 'revise', change_request: changeRequest };
}

// Builds the next attempt. The history of change requests travels with it, so the specialist sees what was
// asked and why, rather than starting from nothing.
export function nextAttempt(task: TaskEnvelope, history: ChangeRequest[]): { task: TaskEnvelope; revision_history: ChangeRequest[] } {
  if (task.attempt >= task.max_attempts) throw new Error('no attempts left');
  return { task: { ...task, attempt: task.attempt + 1 }, revision_history: history };
}
