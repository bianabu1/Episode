// Cost tracking and reconciliation (EP-0906, guide section 9 and billing). Provider costs, infrastructure costs and payment fees
// are kept with their price versions. Each provider cost is matched to a line in the provider's usage export. Estimates stay
// labelled as estimates and never mix with finalized amounts. A reconciliation lists every unmatched record, and month-end
// figures can be published only after a human has reviewed that list.

export interface CostRecord {
  jobId: string;
  provider: string;
  amountCents: number;
  priceVersion: string;
  kind: 'estimate' | 'finalized';
}

export interface UsageExportLine {
  jobId: string;
  provider: string;
  amountCents: number;
}

export interface ReconciliationReport {
  matched: Array<{ jobId: string; differenceCents: number }>;
  unmatchedRecords: string[]; // our records with no provider line
  unmatchedExportLines: string[]; // provider lines with no record of ours
  estimatesExcluded: number;
  finalizedTotalCents: number;
  humanReviewRequired: boolean;
  monthEndPublishable: boolean;
}

export function reconcileCosts(input: {
  records: readonly CostRecord[];
  exportLines: readonly UsageExportLine[];
  toleranceCents: number;
  reviewed: boolean;
}): ReconciliationReport {
  const finalized = input.records.filter((r) => r.kind === 'finalized');
  const exportByJob = new Map(input.exportLines.map((l) => [l.jobId, l]));
  const recordJobs = new Set(finalized.map((r) => r.jobId));

  const matched: ReconciliationReport['matched'] = [];
  const unmatchedRecords: string[] = [];
  for (const record of finalized) {
    const line = exportByJob.get(record.jobId);
    if (!line) {
      unmatchedRecords.push(record.jobId);
      continue;
    }
    const difference = record.amountCents - line.amountCents;
    if (Math.abs(difference) > input.toleranceCents) unmatchedRecords.push(record.jobId);
    else matched.push({ jobId: record.jobId, differenceCents: difference });
  }
  const unmatchedExportLines = input.exportLines.filter((l) => !recordJobs.has(l.jobId)).map((l) => l.jobId);

  const humanReviewRequired = unmatchedRecords.length > 0 || unmatchedExportLines.length > 0;
  return {
    matched,
    unmatchedRecords,
    unmatchedExportLines,
    estimatesExcluded: input.records.length - finalized.length,
    finalizedTotalCents: finalized.reduce((sum, r) => sum + r.amountCents, 0),
    humanReviewRequired,
    monthEndPublishable: !humanReviewRequired || input.reviewed,
  };
}
