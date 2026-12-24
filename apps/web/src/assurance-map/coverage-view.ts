// Coverage map view model (EP-1209). Each control has a required evidence frequency. A control with no evidence inside its frequency
// is uncovered, and it is never shown as green. Stale evidence is shown as stale.

export interface CoverageControl {
  id: string;
  name: string;
  everyDays: number;
  lastEvidenceOn: string | null; // ISO date
}

export interface CoverageRow {
  id: string;
  name: string;
  status: 'covered' | 'stale' | 'uncovered';
  ageDays: number | null;
}

export function buildCoverageView(controls: readonly CoverageControl[], today: string): CoverageRow[] {
  const now = Date.parse(today);
  return controls.map((c) => {
    if (c.lastEvidenceOn === null) return { id: c.id, name: c.name, status: 'uncovered', ageDays: null };
    const ageDays = Math.floor((now - Date.parse(c.lastEvidenceOn)) / 86_400_000);
    return { id: c.id, name: c.name, status: ageDays <= c.everyDays ? 'covered' : ageDays <= c.everyDays * 2 ? 'stale' : 'uncovered', ageDays };
  });
}
