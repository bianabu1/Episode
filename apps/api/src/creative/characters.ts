// Character bible, continuity and consent (EP-0612, guide sections 17.6 and 17.8). A likeness or cloned voice
// may be generated only with a valid, unrevoked, unexpired consent record that covers that kind of use. Drift in
// a continuity check always goes to a human; the system never claims perfect continuity.

export type ConsentKind = 'likeness' | 'voice';

export interface ConsentRecord {
  id: string;
  subjectId: string;
  kind: ConsentKind;
  scope: string; // the uses the subject agreed to, for example "episode:2026-s1"
  grantedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface GenerationRequest {
  subjectId: string;
  kind: ConsentKind;
  scope: string;
}

export type ConsentCheck = { allowed: true; consentId: string } | { allowed: false; reason: string };

// Finds a consent that is active now and whose scope matches the request exactly. Revocation and expiry both
// end a consent immediately; a scope never covers a different use.
export function checkConsent(request: GenerationRequest, records: readonly ConsentRecord[], now: Date): ConsentCheck {
  const matching = records.filter((r) => r.subjectId === request.subjectId && r.kind === request.kind && r.scope === request.scope);
  if (matching.length === 0) return { allowed: false, reason: `no ${request.kind} consent for this scope` };
  const active = matching.find((r) => r.revokedAt === null && r.grantedAt <= now && now < r.expiresAt);
  if (!active) return { allowed: false, reason: `${request.kind} consent is revoked or expired` };
  return { allowed: true, consentId: active.id };
}

export interface CharacterBible {
  seriesId: string;
  version: number;
  name: string;
  role: string;
  appearance: string;
  referenceImageIds: readonly string[];
  voice: string | null;
  wardrobe: string;
  forbiddenChanges: readonly string[];
  approved: boolean;
}

// A bible is usable for generation only when it is approved and has at least one reference image and a name.
export function assertBibleUsable(bible: CharacterBible): void {
  if (!bible.approved) throw new Error(`character bible v${bible.version} is not approved`);
  if (bible.name.trim() === '') throw new Error('character bible has no name');
  if (bible.referenceImageIds.length === 0) throw new Error('character bible has no reference images');
}

export interface ContinuityResult {
  shotId: string;
  similarity: number | null; // 0 to 1 from a similarity signal, null when none is available
}

export interface ContinuityReview {
  shotId: string;
  drift: boolean;
  reason: string;
  requiresHumanReview: true;
}

// Every shot in a series goes to a human, whatever the similarity signal says. A shot below the similarity
// floor, or with no signal at all, is marked as drift so the reviewer sees it first.
export function reviewContinuity(results: readonly ContinuityResult[], similarityFloor: number): ContinuityReview[] {
  return results.map((result): ContinuityReview => {
    if (result.similarity === null) return { shotId: result.shotId, drift: true, reason: 'no similarity signal', requiresHumanReview: true };
    if (result.similarity < similarityFloor) {
      return { shotId: result.shotId, drift: true, reason: `similarity ${result.similarity} is below ${similarityFloor}`, requiresHumanReview: true };
    }
    return { shotId: result.shotId, drift: false, reason: 'similarity signal within range; human review still required', requiresHumanReview: true };
  });
}
