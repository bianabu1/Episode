import { describe, expect, it } from 'vitest';
import { type CalendarItem, collisionsFor, formatInTimeZone, reschedule } from '../src/calendar/calendar.ts';

// EP-0705: times are stored in UTC and shown in an explicit timezone; a published item is never rescheduled; a
// reschedule needs confirmation; same-channel collisions are reported.

const item = (overrides: Partial<CalendarItem> = {}): CalendarItem => ({
  id: 'post-1',
  channel: 'instagram',
  state: 'scheduled',
  scheduledAtUtc: '2026-06-01T10:00:00Z',
  ...overrides,
});

describe('content calendar (EP-0705)', () => {
  it('shows the same stored instant in the timezone the viewer asks for', () => {
    expect(formatInTimeZone('2026-06-01T10:00:00Z', 'UTC')).toBe('2026-06-01 10:00 (UTC)');
    expect(formatInTimeZone('2026-06-01T10:00:00Z', 'Asia/Jerusalem')).toBe('2026-06-01 13:00 (Asia/Jerusalem)');
    expect(formatInTimeZone('2026-06-01T10:00:00Z', 'America/New_York')).toBe('2026-06-01 06:00 (America/New_York)');
  });

  it('refuses to reschedule a published item, whatever the confirmation', () => {
    expect(reschedule([item({ state: 'published' })], 'post-1', '2026-06-02T10:00:00Z', true)).toEqual({
      ok: false,
      reason: 'a published item cannot be rescheduled',
    });
  });

  it('requires confirmation before rescheduling a scheduled item', () => {
    expect(reschedule([item()], 'post-1', '2026-06-02T10:00:00Z', false)).toEqual({ ok: false, reason: 'reschedule must be confirmed' });
    const moved = reschedule([item()], 'post-1', '2026-06-02T10:00:00Z', true);
    expect(moved).toMatchObject({ ok: true, item: { scheduledAtUtc: '2026-06-02T10:00:00Z' }, warnings: [] });
  });

  it('warns about another item on the same channel within the collision window, but not on another channel', () => {
    const items = [item(), item({ id: 'post-2', scheduledAtUtc: '2026-06-02T09:50:00Z' }), item({ id: 'post-3', channel: 'tiktok', scheduledAtUtc: '2026-06-02T10:00:00Z' })];
    const moved = reschedule(items, 'post-1', '2026-06-02T10:15:00Z', true);
    expect(moved.ok && moved.warnings).toEqual(['instagram already has post-2 within 30 minutes']);
    expect(collisionsFor(item({ scheduledAtUtc: '2026-06-02T10:00:00Z' }), [item({ id: 'post-4', scheduledAtUtc: '2026-06-02T10:31:00Z' })])).toEqual([]);
  });
});
