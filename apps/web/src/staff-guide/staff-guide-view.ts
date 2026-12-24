// Staff Guide metrics view model (EP-1112). Rates are computed from counts and are not shown when the denominator is zero.
// Unanswered and low-rated questions are listed as the documentation backlog (EP-0514).

export interface GuideCounts {
  questions: number;
  answeredWithSource: number;
  unanswered: number;
  lowRated: number;
}

export interface StaffGuideView {
  answerRate: string;
  unansweredRate: string;
  lowRatedRate: string;
}

export interface RunbookArticle {
  id: string;
  title: string;
  audiences: ReadonlyArray<'customer' | 'staff'>;
}

// The runbook index (EP-1112) lists staff articles for platform staff only. Customers and other roles get an empty list, so a
// customer cannot discover that a runbook exists.
export function buildRunbookIndex(articles: readonly RunbookArticle[], who: { audience: 'customer' | 'staff'; workspace: string }): RunbookArticle[] {
  if (who.audience !== 'staff' || who.workspace !== 'platform') return [];
  return articles.filter((a) => a.audiences.includes('staff'));
}

function rate(part: number, whole: number): string {
  return whole === 0 ? 'No questions yet' : `${Math.round((part / whole) * 100)}%`;
}

export function buildStaffGuideView(counts: GuideCounts): StaffGuideView {
  return {
    answerRate: rate(counts.answeredWithSource, counts.questions),
    unansweredRate: rate(counts.unanswered, counts.questions),
    lowRatedRate: rate(counts.lowRated, counts.questions),
  };
}
