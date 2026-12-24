import type { SqlClient } from '@episode/db';

// Platform finance figures (EP-0907), read through the platform-only database functions. The database decides who may read them.
// Month-end is reported as not reviewed until a review record exists, so it stays held. The shape matches the web screen's input
// (apps/web/src/finance/finance-view.ts); it is written out here so the API does not import from the web app.

export interface PlatformFinanceView {
  period: string;
  finalizedTotalCents: number | null;
  unmatchedRecords: number | null;
  humanReviewed: boolean;
  failureCosts: Array<{ provider: string; model: string; contentType: string; unrecoveredCredits: number }>;
}

interface TotalsRow {
  finalized_cents: string | number;
  unmatched_records: string | number;
  unmatched_export_lines: string | number;
}

interface FailureRow {
  provider: string;
  model: string;
  content_type: string;
  unrecovered_credits: string | number;
}

export async function getPlatformFinance(client: SqlClient, input: { tokenHash: string; period: string }): Promise<PlatformFinanceView> {
  const totals = await client.query<TotalsRow>('SELECT * FROM platform_finance_totals($1, $2)', [input.tokenHash, input.period]);
  const failures = await client.query<FailureRow>('SELECT * FROM platform_failure_costs($1, $2)', [input.tokenHash, input.period]);
  const row = totals.rows[0]!;
  return {
    period: input.period,
    finalizedTotalCents: Number(row.finalized_cents),
    unmatchedRecords: Number(row.unmatched_records) + Number(row.unmatched_export_lines),
    humanReviewed: false,
    failureCosts: failures.rows.map((f) => ({
      provider: f.provider,
      model: f.model,
      contentType: f.content_type,
      unrecoveredCredits: Number(f.unrecovered_credits),
    })),
  };
}
