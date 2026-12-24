import { describe, expect, it } from 'vitest';
import { type Transcript, applyRetention, createSupportTicket, documentationBacklog, redact, summarizeForSupport } from '../src/support/escalation.ts';

// EP-0514: a ticket exists only with consent and carries a redacted summary; unanswered or low-rated questions feed docs;
// transcripts are removed after retention or on the user's request.

const transcript = (overrides: Partial<Transcript> = {}): Transcript => ({
  id: 't-1',
  tenantId: 'org-1',
  userId: 'u-1',
  createdAt: new Date('2026-06-01T00:00:00Z'),
  messages: [
    { role: 'user', text: 'My export failed, mail me at jane@example.com' },
    { role: 'assistant', text: 'Sorry, try again later.' },
    { role: 'user', text: 'Call +44 20 7946 0958 or use key sk_live_abcdef123456' },
  ],
  ...overrides,
});

describe('escalation and learning loop (EP-0514)', () => {
  it('creates no ticket without the user\'s consent', () => {
    expect(createSupportTicket(transcript(), false)).toBeNull();
  });

  it('creates a ticket with a redacted summary of the user messages only, after consent', () => {
    const ticket = createSupportTicket(transcript(), true);
    expect(ticket).toEqual({
      transcriptId: 't-1',
      tenantId: 'org-1',
      summary: 'My export failed, mail me at [email] | Call [phone] or use key [secret]',
    });
    expect(ticket!.summary).not.toContain('Sorry');
  });

  it('redacts emails, phone numbers and secret-looking tokens', () => {
    expect(redact('contact a.b@c.io or +1 415 555 0100')).toBe('contact [email] or [phone]');
    expect(summarizeForSupport(transcript({ messages: [{ role: 'user', text: 'x'.repeat(900) }] })).length).toBe(500);
  });

  it('feeds unanswered and low-rated questions to the documentation backlog, most asked first', () => {
    const backlog = documentationBacklog([
      { question: 'How do I export?', answered: false, rating: null },
      { question: 'How do I export?', answered: true, rating: 1 },
      { question: 'What is a series?', answered: true, rating: 2 },
      { question: 'Where is billing?', answered: true, rating: 5 },
    ]);
    expect(backlog).toEqual([
      { question: 'How do I export?', count: 2 },
      { question: 'What is a series?', count: 1 },
    ]);
  });

  it('removes transcripts past the retention window, and any the user deleted', () => {
    const now = new Date('2026-07-01T00:00:00Z');
    const transcripts = [
      transcript({ id: 'recent', createdAt: new Date('2026-06-20T00:00:00Z') }),
      transcript({ id: 'old', createdAt: new Date('2026-01-01T00:00:00Z') }),
      transcript({ id: 'deleted', createdAt: new Date('2026-06-25T00:00:00Z') }),
    ];
    expect(applyRetention(transcripts, now, 30, new Set(['deleted'])).map((t) => t.id)).toEqual(['recent']);
  });
});
