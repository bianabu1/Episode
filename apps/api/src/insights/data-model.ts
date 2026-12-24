// Insight data model (EP-1001, guide section 10). Every insight is derived from named source events, and a record without its
// sources is refused. Each insight kind declares which events it may use and which fields it must carry. Free text is checked for
// identifiable content before the record is stored, so the aggregate layer (EP-1004) never receives a private identifier.

import { looksIdentifiable } from './privacy.ts';

export const INSIGHT_KINDS = ['profile', 'usage', 'health', 'segment'] as const;
export type InsightKind = (typeof INSIGHT_KINDS)[number];

export interface InsightSchema {
  kind: InsightKind;
  sourceEvents: readonly string[];
  requiredFields: readonly string[];
}

export const INSIGHT_SCHEMAS: Readonly<Record<InsightKind, InsightSchema>> = {
  profile: { kind: 'profile', sourceEvents: ['account.created', 'plan.changed'], requiredFields: ['plan', 'segment'] },
  usage: { kind: 'usage', sourceEvents: ['job.completed', 'job.failed'], requiredFields: ['period', 'jobs'] },
  health: { kind: 'health', sourceEvents: ['login.succeeded', 'job.failed', 'support.ticket_opened'], requiredFields: ['period', 'score'] },
  segment: { kind: 'segment', sourceEvents: ['account.created', 'job.completed'], requiredFields: ['segment', 'rule'] },
};

export interface InsightRecord {
  kind: InsightKind;
  tenantId: string;
  sourceEvents: readonly string[];
  fields: Readonly<Record<string, unknown>>;
  note: string;
}

export function validateInsight(record: InsightRecord): string[] {
  const schema = INSIGHT_SCHEMAS[record.kind];
  if (!schema) return [`unknown insight kind: ${record.kind}`];
  const problems: string[] = [];
  if (record.sourceEvents.length === 0) problems.push('an insight needs at least one source event');
  for (const event of record.sourceEvents) {
    if (!schema.sourceEvents.includes(event)) problems.push(`${event} is not a source for ${record.kind}`);
  }
  for (const field of schema.requiredFields) {
    if (record.fields[field] === undefined || record.fields[field] === null) problems.push(`missing field ${field}`);
  }
  if (looksIdentifiable(record.note)) problems.push('note contains identifiable content and is not stored');
  return problems;
}
