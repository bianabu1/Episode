import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0705 on the database: times are stored in UTC, a published item is never rescheduled, and a reschedule needs confirmation.

describe('persistent content calendar (EP-0705)', () => {
  let db: PGlite;
  let org: string;
  let member: string;
  let memberToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('cal-a', 'A') RETURNING id")).rows[0]!.id;
    member = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('cal-owner@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [org, member]);
    memberToken = await tokenFor(member);
  });

  const schedule = async (at: string) =>
    (await db.query<{ schedule_calendar_item: string }>('SELECT schedule_calendar_item($1, $2, $3, $4, $5::timestamptz) AS schedule_calendar_item', [memberToken, org, 'instagram', 'Spring post', at])).rows[0]!.schedule_calendar_item;

  it('stores scheduled times in UTC and lists them in order for the channel', async () => {
    await schedule('2026-06-02T12:00:00Z');
    await schedule('2026-06-01T09:30:00Z');
    const rows = await db.query<{ scheduled_at: Date }>('SELECT scheduled_at FROM calendar_for_channel($1, $2, $3)', [memberToken, org, 'instagram']);
    expect(rows.rows.map((r) => new Date(r.scheduled_at).toISOString())).toEqual(['2026-06-01T09:30:00.000Z', '2026-06-02T12:00:00.000Z']);
  });

  it('reschedules a scheduled item only with confirmation', async () => {
    const id = await schedule('2026-06-01T09:30:00Z');
    await expect(db.query('SELECT reschedule_calendar_item($1, $2, $3, $4::timestamptz, $5)', [memberToken, org, id, '2026-06-03T09:30:00Z', false])).rejects.toMatchObject({
      code: '22023',
    });
    await db.query('SELECT reschedule_calendar_item($1, $2, $3, $4::timestamptz, $5)', [memberToken, org, id, '2026-06-03T09:30:00Z', true]);
    const rows = await db.query<{ scheduled_at: Date }>('SELECT scheduled_at FROM calendar_for_channel($1, $2, $3)', [memberToken, org, 'instagram']);
    expect(new Date(rows.rows[0]!.scheduled_at).toISOString()).toBe('2026-06-03T09:30:00.000Z');
  });

  it('refuses to reschedule a published item, even with confirmation', async () => {
    const id = await schedule('2026-06-01T09:30:00Z');
    await db.query('SELECT mark_calendar_item_published($1, $2, $3)', [memberToken, org, id]);
    await expect(db.query('SELECT reschedule_calendar_item($1, $2, $3, $4::timestamptz, $5)', [memberToken, org, id, '2026-06-03T09:30:00Z', true])).rejects.toMatchObject({
      code: '55000',
    });
  });

  it('does not let a non-member read the calendar', async () => {
    const id = await schedule('2026-06-01T09:30:00Z');
    await db.query('SELECT mark_calendar_item_published($1, $2, $3)', [memberToken, org, id]);
    const outsider = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('cal-x@example.com', 'x') RETURNING id")).rows[0]!.id;
    const outsiderToken = await tokenFor(outsider);
    await expect(db.query('SELECT * FROM calendar_for_channel($1, $2, $3)', [outsiderToken, org, 'instagram'])).rejects.toMatchObject({ code: '42501' });
  });
});
