import { type Answer, type Article, composeAnswer, type GuideAudience, retrieveArticles } from './guide-policy.ts';

// The model sees only the articles this user may read. Its citations are checked against that same set by composeAnswer.
export interface GuideModel {
  complete(input: { question: string; articles: ReadonlyArray<Pick<Article, 'id' | 'body'>> }): Promise<{ text: string; citedIds: string[] }>;
}

export async function composeGuideAnswer(
  question: string,
  who: GuideAudience,
  articles: readonly Article[],
  model: GuideModel,
): Promise<Answer> {
  const trimmed = question.trim();
  if (trimmed.length === 0 || trimmed.length > 500) {
    return { kind: 'no_source', text: 'Please ask a question of up to 500 characters.' };
  }
  const retrieved = retrieveArticles(articles, who);
  if (retrieved.length === 0) {
    return { kind: 'no_source', text: 'I do not have a source for that. I can connect you with a person.' };
  }
  const reply = await model.complete({ question: trimmed, articles: retrieved.map(({ id, body }) => ({ id, body })) });
  return composeAnswer(reply.text, reply.citedIds, retrieved);
}
