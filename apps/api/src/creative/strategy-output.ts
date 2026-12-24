// Strategy outputs (EP-0601, guide section 17). Market research, brand strategy and campaign strategy agents produce
// versioned outputs. Every claim cites retrievable sources or is flagged as an assumption. A conflict between outputs
// must be resolved by the team leader before approval. Only the human owner can approve an output.

export interface SourceRef {
  id: string;
  url: string; // must be https
  retrievedAt: string; // ISO timestamp of the retrieval that supports the claims
}

export interface Claim {
  text: string;
  sourceIds: readonly string[];
  assumption: boolean; // an assumption is flagged and needs no citation, but it is always shown as one
}

export interface Conflict {
  withOutput: string;
  resolution: string | null; // set by the team leader; null means unresolved
}

export interface StrategyOutput {
  outputId: string;
  kind: 'market_research' | 'brand_strategy' | 'campaign_strategy';
  version: number;
  claims: readonly Claim[];
  conflicts: readonly Conflict[];
}

export function validateStrategyOutput(output: StrategyOutput, sources: ReadonlyMap<string, SourceRef>): string[] {
  const problems: string[] = [];
  if (output.claims.length === 0) problems.push('output has no claims');
  output.claims.forEach((claim, index) => {
    if (claim.assumption) return;
    if (claim.sourceIds.length === 0) {
      problems.push(`claim ${index + 1} has no source and is not flagged as an assumption`);
      return;
    }
    for (const id of claim.sourceIds) {
      const source = sources.get(id);
      if (!source) problems.push(`claim ${index + 1} cites unknown source ${id}`);
      else if (!source.url.startsWith('https://') || source.retrievedAt.trim() === '') {
        problems.push(`source ${id} is not retrievable`);
      }
    }
  });
  for (const conflict of output.conflicts) {
    if (conflict.resolution === null) problems.push(`conflict with ${conflict.withOutput} is unresolved`);
  }
  return problems;
}

export type ApprovalResult = { approved: true; approvedBy: string; outputId: string; version: number } | { approved: false; problems: string[] };

// The approver must be the human owner. Agent roles never approve, whatever their score.
export function approveStrategyOutput(
  output: StrategyOutput,
  sources: ReadonlyMap<string, SourceRef>,
  approver: { id: string; role: string },
): ApprovalResult {
  if (approver.role !== 'owner') return { approved: false, problems: ['only the human owner can approve strategy'] };
  const problems = validateStrategyOutput(output, sources);
  if (problems.length > 0) return { approved: false, problems };
  return { approved: true, approvedBy: approver.id, outputId: output.outputId, version: output.version };
}
