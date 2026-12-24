// Guide release gates (EP-1113, guide section 20). The Guide may be released only when its evaluation suite passes in full and the
// permission manifest it was tested against is the one in force. A change to the manifest after testing means the test no longer
// describes what ships, so the release is blocked until the suite runs again.

export interface GuideReleaseInput {
  suitePassed: number;
  suiteTotal: number;
  testedManifestHash: string;
  currentManifestHash: string;
  suiteRunAt: Date;
  manifestChangedAt: Date | null;
}

export function guideReleaseBlockers(input: GuideReleaseInput): string[] {
  const blockers: string[] = [];
  if (input.suiteTotal === 0) blockers.push('the guide evaluation suite has no cases');
  else if (input.suitePassed !== input.suiteTotal) blockers.push(`${input.suiteTotal - input.suitePassed} guide evaluation case(s) fail`);
  if (input.testedManifestHash !== input.currentManifestHash) blockers.push('the permission manifest changed after the suite last ran');
  if (input.manifestChangedAt !== null && input.manifestChangedAt > input.suiteRunAt) {
    blockers.push('the manifest changed after the suite run; run the suite again');
  }
  return blockers;
}
