// Owner Executive Overview view model (EP-1101). Shows platform-wide counts from real aggregates the caller supplies, and marks
// any figure with no data as unavailable rather than zero. Customer-level detail never appears here, only totals.

export interface ExecutiveInputs {
  activeTenants: number | null;
  suspendedTenants: number | null;
  openIncidents: number | null;
  releasesBlocked: number | null;
  driftFindings: number | null;
}

export interface ExecutiveTile {
  label: string;
  display: string;
  attention: boolean;
}

export function buildExecutiveView(input: ExecutiveInputs): { tiles: ExecutiveTile[] } {
  const tile = (label: string, value: number | null, attentionWhen: (n: number) => boolean): ExecutiveTile => ({
    label,
    display: value === null ? 'No data yet' : String(value),
    attention: value !== null && attentionWhen(value),
  });
  return {
    tiles: [
      tile('Active tenants', input.activeTenants, () => false),
      tile('Suspended tenants', input.suspendedTenants, (n) => n > 0),
      tile('Open incidents', input.openIncidents, (n) => n > 0),
      tile('Releases blocked', input.releasesBlocked, (n) => n > 0),
      tile('Drift findings', input.driftFindings, (n) => n > 0),
    ],
  };
}
