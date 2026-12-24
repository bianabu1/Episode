// Publishing pipeline (EP-0802, guide section 8). A post is validated against platform rules, checked for approval through the
// gate rules (EP-0709), and checked for a usable publishing connection (EP-0801). Submission is idempotent. A timeout after
// submission is an unknown outcome: the pipeline reconciles with the platform before it retries, so a post is never duplicated.

import { type Connection, publishingAllowed } from '../integrations/oauth.ts';
import { type WorkflowDefinition } from '../workflows/definition.ts';
import { type GateDecision, deliveryBlockers } from '../workflows/gates.ts';

export interface PlatformRules {
  maxCaptionChars: number;
  allowedAspectRatios: readonly string[];
  maxVideoSeconds: number;
}

export interface PostDraft {
  id: string;
  caption: string;
  aspectRatio: string;
  videoSeconds: number;
  approved: boolean;
  requiredScopes: readonly string[];
}

export function validatePost(post: PostDraft, rules: PlatformRules): string[] {
  const problems: string[] = [];
  if (post.caption.length > rules.maxCaptionChars) problems.push(`caption is ${post.caption.length} characters; the limit is ${rules.maxCaptionChars}`);
  if (!rules.allowedAspectRatios.includes(post.aspectRatio)) problems.push(`aspect ratio ${post.aspectRatio} is not allowed`);
  if (post.videoSeconds > rules.maxVideoSeconds) problems.push(`video is ${post.videoSeconds}s; the limit is ${rules.maxVideoSeconds}s`);
  return problems;
}

export type PlatformOutcome =
  | { kind: 'accepted'; platformPostId: string }
  | { kind: 'rejected'; reason: string }
  | { kind: 'timeout' };

// The platform port. `lookup` finds a post already created under this idempotency key, so a timeout can be reconciled.
export interface PlatformPort {
  submit(post: PostDraft, idempotencyKey: string): Promise<PlatformOutcome>;
  lookup(idempotencyKey: string): Promise<string | null>;
}

export type PublishResult =
  | { status: 'published'; platformPostId: string; submissions: number }
  | { status: 'not_published'; reason: string; submissions: number };

export async function publishPost(input: {
  post: PostDraft;
  rules: PlatformRules;
  connection: Connection;
  now: Date;
  platform: PlatformPort;
  idempotencyKey: string;
  // Optional: the workflow whose gates must have passed for this asset version before delivery (EP-0709).
  gates?: { definition: WorkflowDefinition; deliveryNodeId: string; decisions: readonly GateDecision[]; assetVersion: string };
}): Promise<PublishResult> {
  if (!input.post.approved) return { status: 'not_published', reason: 'post is not approved', submissions: 0 };
  if (input.gates) {
    const blockers = deliveryBlockers(input.gates.definition, input.gates.deliveryNodeId, input.gates.decisions, input.gates.assetVersion);
    if (blockers.length > 0) return { status: 'not_published', reason: `gates not passed: ${blockers.join(', ')}`, submissions: 0 };
  }
  const problems = validatePost(input.post, input.rules);
  if (problems.length > 0) return { status: 'not_published', reason: problems.join('; '), submissions: 0 };
  const connection = publishingAllowed(input.connection, input.now, input.post.requiredScopes);
  if (!connection.allowed) return { status: 'not_published', reason: connection.reason, submissions: 0 };

  // A key that already produced a post is reconciled, never submitted again.
  const existing = await input.platform.lookup(input.idempotencyKey);
  if (existing) return { status: 'published', platformPostId: existing, submissions: 0 };

  const outcome = await input.platform.submit(input.post, input.idempotencyKey);
  if (outcome.kind === 'accepted') return { status: 'published', platformPostId: outcome.platformPostId, submissions: 1 };
  if (outcome.kind === 'rejected') return { status: 'not_published', reason: `platform rejected the post: ${outcome.reason}`, submissions: 1 };

  // Timeout after submission: the post may exist. Reconcile first, and resubmit only if the platform has no record.
  const reconciled = await input.platform.lookup(input.idempotencyKey);
  if (reconciled) return { status: 'published', platformPostId: reconciled, submissions: 1 };
  return { status: 'not_published', reason: 'outcome unknown after timeout; no record found, retry is safe with the same key', submissions: 1 };
}
