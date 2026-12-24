// Creative quality and UI consistency release gates (EP-1208, guide section 17.5 and 18). A creative release for a content type goes
// ahead only when every asset in it passed its quality gate on its current version, with a recorded human decision and no open
// consistency finding. A missing decision or an agent-only decision blocks the release.

export interface AssetDecision {
  assetId: string;
  version: string;
  qualityPassed: boolean;
  humanApproved: boolean;
  agentOnly: boolean;
}

export interface ConsistencyFinding {
  assetId: string;
  resolved: boolean;
  description: string;
}

export function creativeReleaseBlockers(input: {
  assets: readonly AssetDecision[];
  findings: readonly ConsistencyFinding[];
}): string[] {
  const blockers: string[] = [];
  for (const asset of input.assets) {
    if (!asset.qualityPassed) blockers.push(`${asset.assetId} ${asset.version} did not pass quality`);
    if (asset.agentOnly || !asset.humanApproved) blockers.push(`${asset.assetId} ${asset.version} has no human approval`);
  }
  for (const finding of input.findings) {
    if (!finding.resolved) blockers.push(`${finding.assetId}: ${finding.description}`);
  }
  return blockers;
}
