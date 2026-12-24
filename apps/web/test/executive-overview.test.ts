import { describe, expect, it } from 'vitest';
import { buildExecutiveView } from '../src/executive/executive-view';

// EP-1101: a figure with no data is shown as unavailable, never as zero, and only a non-zero problem count asks for attention.
describe('owner executive overview (EP-1101)', () => {
  it('shows a missing figure as "No data yet", not as zero', () => {
    const view = buildExecutiveView({ activeTenants: null, suspendedTenants: null, openIncidents: null, releasesBlocked: null, driftFindings: null });
    expect(view.tiles.every((t) => t.display === 'No data yet')).toBe(true);
    expect(view.tiles.some((t) => t.attention)).toBe(false);
  });

  it('asks for attention only on a problem tile with a non-zero count', () => {
    const view = buildExecutiveView({ activeTenants: 40, suspendedTenants: 0, openIncidents: 2, releasesBlocked: 0, driftFindings: 1 });
    const attention = Object.fromEntries(view.tiles.map((t) => [t.label, t.attention]));
    expect(attention).toEqual({
      'Active tenants': false,
      'Suspended tenants': false,
      'Open incidents': true,
      'Releases blocked': false,
      'Drift findings': true,
    });
  });
});
