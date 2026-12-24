// Financial intelligence view model (EP-1117). Shows the reconciliation outcome and the unrecovered cost of failures per provider,
// model and content type. Month-end is shown as publishable only after a human has reviewed the exceptions (EP-0906).

export interface FailureCostRow {
  provider: string;
  model: string;
  contentType: string;
  unrecoveredCredits: number;
}

export interface FinanceInputs {
  finalizedTotalCents: number | null;
  unmatchedRecords: number | null;
  humanReviewed: boolean;
  failureCosts: readonly FailureCostRow[];
}

export interface FinanceView {
  finalized: string;
  exceptions: string;
  monthEnd: string;
  failures: Array<FailureCostRow & { label: string }>;
}

export function buildFinanceView(input: FinanceInputs): FinanceView {
  const unmatched = input.unmatchedRecords ?? null;
  const publishable = unmatched === 0 || (unmatched !== null && input.humanReviewed);
  return {
    finalized: input.finalizedTotalCents === null ? 'No data yet' : `$${(input.finalizedTotalCents / 100).toFixed(2)}`,
    exceptions: unmatched === null ? 'No data yet' : `${unmatched} unmatched`,
    monthEnd: unmatched === null ? 'Not yet computed' : publishable ? 'Publishable' : 'Awaiting human review of exceptions',
    failures: input.failureCosts.map((f) => ({ ...f, label: `${f.provider} / ${f.model} / ${f.contentType}` })),
  };
}
