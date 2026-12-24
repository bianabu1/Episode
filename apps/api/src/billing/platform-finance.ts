// Platform finance inputs (EP-0907). Builds the figures the financial intelligence screen shows from the reconciliation report
// (EP-0906) and the margin snapshots (EP-0912). The shape matches the web view model, so no figure is typed in by hand.
// Failure cost rows come from the caller because they are read from the ledger.
import type { ReconciliationReport } from './cost-reconciliation.ts';
import { type MarginSnapshot, marginAlerts } from './profitability.ts';

export interface FailureCostRow {
  provider: string;
  model: string;
  contentType: string;
  unrecoveredCredits: number;
}

export interface PlatformFinanceInputs {
  finalizedTotalCents: number | null;
  unmatchedRecords: number | null;
  humanReviewed: boolean;
  failureCosts: readonly FailureCostRow[];
  marginAlerts: string[];
}

export function buildPlatformFinanceInputs(input: {
  reconciliation: ReconciliationReport | null;
  reviewed: boolean;
  margins: readonly MarginSnapshot[];
  marginFloorPercent: number;
  failureCosts: readonly FailureCostRow[];
}): PlatformFinanceInputs {
  const r = input.reconciliation;
  return {
    finalizedTotalCents: r ? r.finalizedTotalCents : null,
    unmatchedRecords: r ? r.unmatchedRecords.length + r.unmatchedExportLines.length : null,
    humanReviewed: input.reviewed,
    failureCosts: input.failureCosts,
    marginAlerts: marginAlerts(input.margins, input.marginFloorPercent),
  };
}
