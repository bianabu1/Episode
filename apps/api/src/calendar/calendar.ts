// Content calendar rules (EP-0705, guide section 9). Every time is stored in UTC. A time is shown in an explicit timezone,
// either the viewer's or the channel's, and never in an implicit one. Published items cannot be rescheduled. A reschedule
// needs an explicit confirmation. Items on the same channel that fall within the collision window raise a warning.

export const CALENDAR_STATES = ['draft', 'scheduled', 'published', 'failed'] as const;
export type CalendarState = (typeof CALENDAR_STATES)[number];

export interface CalendarItem {
  id: string;
  channel: string;
  state: CalendarState;
  scheduledAtUtc: string; // ISO 8601 with a Z suffix
}

export const COLLISION_WINDOW_MINUTES = 30;

// Formats a stored UTC instant in the named IANA timezone, for example "2026-06-01 13:00 (Asia/Jerusalem)".
export function formatInTimeZone(utcIso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcIso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')} (${timeZone})`;
}

export type RescheduleResult = { ok: true; item: CalendarItem; warnings: string[] } | { ok: false; reason: string };

export function reschedule(
  items: readonly CalendarItem[],
  itemId: string,
  newUtcIso: string,
  confirmed: boolean,
): RescheduleResult {
  const item = items.find((i) => i.id === itemId);
  if (!item) return { ok: false, reason: `unknown item ${itemId}` };
  if (item.state === 'published') return { ok: false, reason: 'a published item cannot be rescheduled' };
  if (!confirmed) return { ok: false, reason: 'reschedule must be confirmed' };
  const moved: CalendarItem = { ...item, scheduledAtUtc: newUtcIso };
  return { ok: true, item: moved, warnings: collisionsFor(moved, items.filter((i) => i.id !== itemId)) };
}

export function collisionsFor(item: CalendarItem, others: readonly CalendarItem[]): string[] {
  const at = Date.parse(item.scheduledAtUtc);
  return others
    .filter((o) => o.channel === item.channel && Math.abs(Date.parse(o.scheduledAtUtc) - at) <= COLLISION_WINDOW_MINUTES * 60_000)
    .map((o) => `${item.channel} already has ${o.id} within ${COLLISION_WINDOW_MINUTES} minutes`);
}

export function filterByChannel(items: readonly CalendarItem[], channel: string): CalendarItem[] {
  return items.filter((i) => i.channel === channel);
}
