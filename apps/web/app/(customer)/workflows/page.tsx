import { WorkflowBuilderPanel } from '../../../src/workflows/WorkflowBuilderPanel';
import { buildBuilderView } from '../../../src/workflows/builder-view';

// The standard delivery lifecycle, as the API's template defines it. Problems come from the API's validation on save; none here.
const STUB_NODES = [
  { id: 'brief', type: 'task', owner: 'team-leader', dependsOn: [], approvalRule: 'none' },
  { id: 'production', type: 'task', owner: 'team-leader', dependsOn: ['brief'], approvalRule: 'none' },
  { id: 'quality', type: 'quality_gate', owner: 'media-qa', dependsOn: ['production'], approvalRule: 'owner' },
  { id: 'art_review', type: 'art_director_approval', owner: 'art-director', dependsOn: ['quality'], approvalRule: 'art_director' },
  { id: 'publishing', type: 'publish', owner: 'publisher', dependsOn: ['art_review'], approvalRule: 'owner' },
];

export default function WorkflowsPage() {
  return <WorkflowBuilderPanel view={buildBuilderView(STUB_NODES, [])} />;
}
