// Incident process and drills (EP-1213, guide section 12). An incident moves through fixed stages and each move is recorded on a
// timeline. It cannot be closed until a post-incident review is recorded. Drills use the same stages and are marked as drills,
// so they cannot be mistaken for real incidents in the record.

export const INCIDENT_STAGES = ['detected', 'triaged', 'mitigating', 'resolved', 'reviewed', 'closed'] as const;
export type IncidentStage = (typeof INCIDENT_STAGES)[number];

export interface Incident {
  id: string;
  drill: boolean;
  stage: IncidentStage;
  timeline: Array<{ stage: IncidentStage; at: string; note: string }>;
  reviewRecorded: boolean;
}

const NEXT: Record<IncidentStage, IncidentStage | null> = {
  detected: 'triaged',
  triaged: 'mitigating',
  mitigating: 'resolved',
  resolved: 'reviewed',
  reviewed: 'closed',
  closed: null,
};

export function openIncident(id: string, drill: boolean, at: string): Incident {
  return { id, drill, stage: 'detected', timeline: [{ stage: 'detected', at, note: drill ? 'drill started' : 'incident detected' }], reviewRecorded: false };
}

export function advanceIncident(incident: Incident, to: IncidentStage, at: string, note: string): Incident {
  if (NEXT[incident.stage] !== to) throw new Error(`cannot move from ${incident.stage} to ${to}`);
  if (to === 'closed' && !incident.reviewRecorded) throw new Error('an incident cannot close before its post-incident review is recorded');
  return { ...incident, stage: to, timeline: [...incident.timeline, { stage: to, at, note }] };
}

export function recordReview(incident: Incident, at: string, summary: string): Incident {
  if (summary.trim() === '') throw new Error('a review needs a summary');
  return { ...incident, reviewRecorded: true, timeline: [...incident.timeline, { stage: incident.stage, at, note: `review: ${summary}` }] };
}
