import { type Answer, type Article, composeAnswer, type GuideAudience, type GuideUser, type RegistryEntry, retrieveArticles, type UiIntent, validateIntent } from './guide-policy.ts';

// The model sees only the articles this user may read. Its citations are checked against that same set by composeAnswer, and any
// UI intent it proposes is checked against the registry and the user's permissions. Nothing the model returns is trusted as is.
export interface GuideModel {
  complete(input: { question: string; articles: ReadonlyArray<Pick<Article, 'id' | 'body'>> }): Promise<{ text: string; citedIds: string[]; intents?: UiIntent[] }>;
}

export type GuideReply = Answer & { intents: UiIntent[]; rejectedIntents: number };

export async function composeGuideAnswer(
  question: string,
  who: GuideAudience,
  articles: readonly Article[],
  model: GuideModel,
  controls: { registry: ReadonlyMap<string, RegistryEntry>; user: GuideUser } = { registry: new Map(), user: { permissions: new Set(), audience: who.audience } },
): Promise<GuideReply> {
  const trimmed = question.trim();
  if (trimmed.length === 0 || trimmed.length > 500) {
    return { kind: 'no_source', text: 'Please ask a question of up to 500 characters.', intents: [], rejectedIntents: 0 };
  }
  const retrieved = retrieveArticles(articles, who);
  if (retrieved.length === 0) {
    return { kind: 'no_source', text: 'I do not have a source for that. I can connect you with a person.', intents: [], rejectedIntents: 0 };
  }
  const reply = await model.complete({ question: trimmed, articles: retrieved.map(({ id, body }) => ({ id, body })) });
  const proposed = reply.intents ?? [];
  const answer = composeAnswer(reply.text, reply.citedIds, retrieved);
  // An answer sent as no_source takes its intents with it, so the bot never points at a screen it cannot explain.
  if (answer.kind !== 'answer') return { ...answer, intents: [], rejectedIntents: proposed.length };
  const intents = proposed.filter((intent) => validateIntent(intent, controls.registry, controls.user).ok);
  return { ...answer, intents, rejectedIntents: proposed.length - intents.length };
}

