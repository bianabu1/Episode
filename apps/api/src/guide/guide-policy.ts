// Guide policy (EP-0511, guide section 20). Every bot output is checked here, never by the model: UI intents must
// exist in the registry, be permitted for the user, and never name an action the bot must not take; retrieval is
// filtered by audience before any text is composed; and an answer must cite a retrieved source or say it does not know.

export const NEVER_BY_BOT = ['approve', 'pay', 'refund', 'publish', 'delete', 'export', 'change_permissions'] as const;

export const INTENT_TYPES = ['navigate', 'highlight', 'prefill', 'open_dialog'] as const;
export type IntentType = (typeof INTENT_TYPES)[number];

export interface RegistryEntry {
  id: string; // a data-guide-id from the route inventory
  requiredPermission: string;
  action?: string; // the business action the control performs, if any
  audience: 'customer' | 'staff';
}

export interface UiIntent {
  type: IntentType;
  targetId: string;
  fields?: Record<string, string>; // prefill only: draft values, never a submission
}

export interface GuideUser {
  permissions: ReadonlySet<string>;
  audience: 'customer' | 'staff';
}

export type IntentDecision =
  | { ok: true }
  | { ok: false; reason: 'unknown_intent_type' | 'unregistered_target' | 'audience' | 'not_permitted' | 'never_by_bot' };

export function validateIntent(intent: UiIntent, registry: ReadonlyMap<string, RegistryEntry>, user: GuideUser): IntentDecision {
  if (!(INTENT_TYPES as readonly string[]).includes(intent.type)) return { ok: false, reason: 'unknown_intent_type' };
  const entry = registry.get(intent.targetId);
  if (!entry) return { ok: false, reason: 'unregistered_target' };
  if (entry.audience !== user.audience) return { ok: false, reason: 'audience' };
  if (entry.action && (NEVER_BY_BOT as readonly string[]).includes(entry.action)) return { ok: false, reason: 'never_by_bot' };
  if (!user.permissions.has(entry.requiredPermission)) return { ok: false, reason: 'not_permitted' };
  return { ok: true };
}

export interface Article {
  id: string;
  audiences: ReadonlyArray<'customer' | 'staff'>;
  agencyOnly: boolean;
  body: string;
}

export interface GuideAudience {
  audience: 'customer' | 'staff';
  workspace: 'agency' | 'client' | 'direct_brand' | 'platform';
}

// Only articles the user may read are returned, so the model never sees the rest.
export function retrieveArticles(articles: readonly Article[], who: GuideAudience): Article[] {
  return articles.filter((article) => {
    if (!article.audiences.includes(who.audience)) return false;
    if (article.agencyOnly && who.workspace !== 'agency' && who.workspace !== 'platform') return false;
    return true;
  });
}

export type Answer =
  | { kind: 'answer'; text: string; citations: string[] }
  | { kind: 'no_source'; text: string };

export function composeAnswer(text: string, citedIds: string[], retrieved: readonly Article[]): Answer {
  const available = new Set(retrieved.map((article) => article.id));
  const valid = citedIds.filter((id) => available.has(id));
  if (valid.length === 0 || valid.length !== citedIds.length) {
    // An answer with no citation, or one citing an article the user cannot see, is not sent.
    return { kind: 'no_source', text: 'I do not have a source for that. I can connect you with a person.' };
  }
  return { kind: 'answer', text, citations: valid };
}
