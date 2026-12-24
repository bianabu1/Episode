import { describe, expect, it } from 'vitest';
import { type GuideModel, composeGuideAnswer } from '../src/guide/composer.ts';
import type { Article } from '../src/guide/guide-policy.ts';

const articles: Article[] = [
  { id: 'publish-basics', audiences: ['customer'], agencyOnly: false, body: 'How to publish a post.' },
  { id: 'agency-billing', audiences: ['customer'], agencyOnly: true, body: 'Agency invoicing.' },
];

const fakeModel = (reply: { text: string; citedIds: string[] }, seen: string[][] = []): GuideModel => ({
  complete: async (input) => {
    seen.push(input.articles.map((a) => a.id));
    return reply;
  },
});

describe('guide composer (EP-0511)', () => {
  it('answers with citations drawn from the articles the user may read', async () => {
    const seen: string[][] = [];
    const answer = await composeGuideAnswer('How do I publish?', { audience: 'customer', workspace: 'client' }, articles, fakeModel({ text: 'Open the calendar.', citedIds: ['publish-basics'] }, seen));
    expect(answer).toMatchObject({ kind: 'answer', text: 'Open the calendar.', citations: ['publish-basics'] });
    expect(seen[0]).toEqual(['publish-basics']);
  });

  it('never gives the model an article the user cannot read', async () => {
    const seen: string[][] = [];
    await composeGuideAnswer('billing?', { audience: 'customer', workspace: 'client' }, articles, fakeModel({ text: 'x', citedIds: ['publish-basics'] }, seen));
    expect(seen[0]).not.toContain('agency-billing');
  });

  it('turns a citation to an unseen article into no_source', async () => {
    const answer = await composeGuideAnswer('billing?', { audience: 'customer', workspace: 'client' }, articles, fakeModel({ text: 'Invoices.', citedIds: ['agency-billing'] }));
    expect(answer.kind).toBe('no_source');
  });

  it('refuses an empty or over-long question without calling the model', async () => {
    let called = false;
    const model: GuideModel = { complete: async () => { called = true; return { text: '', citedIds: [] }; } };
    expect((await composeGuideAnswer('   ', { audience: 'customer', workspace: 'client' }, articles, model)).kind).toBe('no_source');
    expect((await composeGuideAnswer('x'.repeat(501), { audience: 'customer', workspace: 'client' }, articles, model)).kind).toBe('no_source');
    expect(called).toBe(false);
  });
});
