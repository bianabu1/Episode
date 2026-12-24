// Escalation and learning loop (EP-0514, guide section 9). "Talk to a person" creates a ticket with a conversation summary,
// and only after the user consents. The summary is redacted. Unanswered and low-rated questions feed a documentation
// backlog. Transcripts are tenant-scoped, minimal, deletable, and removed once the retention window has passed.

export interface Message {
  role: 'user' | 'assistant';
  text: string;
}

export interface Transcript {
  id: string;
  tenantId: string;
  userId: string;
  createdAt: Date;
  messages: readonly Message[];
}

const REDACTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]'],
  [/\+?\d[\d\s().-]{7,}\d/g, '[phone]'],
  [/\b(sk|pk|ghp|xox[bp])[-_A-Za-z0-9]{8,}\b/g, '[secret]'],
];

export function redact(text: string): string {
  return REDACTIONS.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text);
}

export const SUMMARY_MAX_CHARS = 500;

// A deterministic summary: the redacted user messages, in order, capped in length. It contains no assistant text.
export function summarizeForSupport(transcript: Transcript): string {
  const userLines = transcript.messages.filter((m) => m.role === 'user').map((m) => redact(m.text));
  return userLines.join(' | ').slice(0, SUMMARY_MAX_CHARS);
}

export interface SupportTicket {
  transcriptId: string;
  tenantId: string;
  summary: string;
}

// No ticket without the user's consent. The ticket carries the summary only, never the full transcript.
export function createSupportTicket(transcript: Transcript, consentGiven: boolean): SupportTicket | null {
  if (!consentGiven) return null;
  return { transcriptId: transcript.id, tenantId: transcript.tenantId, summary: summarizeForSupport(transcript) };
}

export interface AnswerFeedback {
  question: string;
  answered: boolean;
  rating: number | null; // 1 to 5, or null when the user did not rate
}

// Unanswered questions and questions rated 2 or lower go to the documentation backlog, grouped by question text.
export function documentationBacklog(feedback: readonly AnswerFeedback[]): Array<{ question: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of feedback) {
    const needsDocs = !item.answered || (item.rating !== null && item.rating <= 2);
    if (needsDocs) counts.set(item.question, (counts.get(item.question) ?? 0) + 1);
  }
  return [...counts.entries()].map(([question, count]) => ({ question, count })).sort((a, b) => b.count - a.count || a.question.localeCompare(b.question));
}

// Removes transcripts older than the retention window, and any transcript the user asked to delete.
export function applyRetention(
  transcripts: readonly Transcript[],
  now: Date,
  retentionDays: number,
  deletedByUser: ReadonlySet<string>,
): Transcript[] {
  const cutoff = now.getTime() - retentionDays * 86_400_000;
  return transcripts.filter((t) => !deletedByUser.has(t.id) && t.createdAt.getTime() >= cutoff);
}
