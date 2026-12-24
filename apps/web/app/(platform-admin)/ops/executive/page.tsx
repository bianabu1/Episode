import { ExecutivePanel } from '../../../../src/executive/ExecutivePanel';
import { buildExecutiveView } from '../../../../src/executive/executive-view';

// Stub totals until the platform API serves live aggregates. Null means no data yet.
export default function ExecutivePage() {
  return <ExecutivePanel tiles={buildExecutiveView({ activeTenants: 12, suspendedTenants: 1, openIncidents: null, releasesBlocked: 2, driftFindings: 0 }).tiles} />;
}
