import { describe, expect, it } from 'vitest';
import type { SqlClient } from '@episode/db';
import { getPlatformFinance } from '../src/platform/finance-store.ts';

// EP-0907 (API layer): the platform finance store maps the database figures to the screen's shape. Month-end stays unreviewed.
const fakeClient = (totals: object, failures: object[]): SqlClient =>
  ({
    query: async (sql: string) => {
      if (sql.includes('platform_finance_totals')) return { rows: [totals] };
      if (sql.includes('platform_failure_costs')) return { rows: failures };
      throw new Error(`unexpected query: ${sql}`);
    },
  }) as unknown as SqlClient;

describe('platform finance store (EP-0907)', () => {
  it('maps the totals, counts unmatched records and export lines together, and keeps month-end unreviewed', async () => {
    const view = await getPlatformFinance(
      fakeClient({ finalized_cents: '22050', unmatched_records: '2', unmatched_export_lines: '1' }, []),
      { tokenHash: 'h', period: '2026-11' },
    );
    expect(view).toEqual({ period: '2026-11', finalizedTotalCents: 22050, unmatchedRecords: 3, humanReviewed: false, failureCosts: [] });
  });

  it('maps failure costs to the screen shape', async () => {
    const view = await getPlatformFinance(
      fakeClient({ finalized_cents: 0, unmatched_records: 0, unmatched_export_lines: 0 }, [
        { provider: 'p1', model: 'm1', content_type: 'video', unrecovered_credits: '20' },
      ]),
      { tokenHash: 'h', period: '2026-11' },
    );
    expect(view.failureCosts).toEqual([{ provider: 'p1', model: 'm1', contentType: 'video', unrecoveredCredits: 20 }]);
  });
});
