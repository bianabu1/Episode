import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0210: terms acceptance is recorded per version and per person.

describe('terms acceptance records (EP-0210)', () => {
  let db: PGlite;
  let aToken: string;
  let bToken: string;

  const tokenFor = async (email: string): Promise<string> => {
    const userId = (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    aToken = await tokenFor('person-a@example.com');
    bToken = await tokenFor('person-b@example.com');
  });

  it('records acceptance of one version and keeps the first acceptance time when repeated', async () => {
    const first = (await db.query<{ accept_terms: Date }>('SELECT accept_terms($1, $2) AS accept_terms', [aToken, '2026-01'])).rows[0]!.accept_terms;
    await new Promise((resolve) => setTimeout(resolve, 15));
    const again = (await db.query<{ accept_terms: Date }>('SELECT accept_terms($1, $2) AS accept_terms', [aToken, '2026-01'])).rows[0]!.accept_terms;

    expect(again).toEqual(first);
    const rows = await db.query<{ count: string }>("SELECT count(*) FROM terms_acceptances WHERE terms_version = '2026-01'");
    expect(Number(rows.rows[0]!.count)).toBe(1);
  });

  it('does not carry an acceptance over to a new version, or to another person', async () => {
    await db.query('SELECT accept_terms($1, $2)', [aToken, '2026-01']);

    const sameVersion = await db.query<{ terms_accepted: boolean }>('SELECT terms_accepted($1, $2) AS terms_accepted', [aToken, '2026-01']);
    const newVersion = await db.query<{ terms_accepted: boolean }>('SELECT terms_accepted($1, $2) AS terms_accepted', [aToken, '2026-02']);
    const otherPerson = await db.query<{ terms_accepted: boolean }>('SELECT terms_accepted($1, $2) AS terms_accepted', [bToken, '2026-01']);

    expect(sameVersion.rows[0]!.terms_accepted).toBe(true);
    expect(newVersion.rows[0]!.terms_accepted).toBe(false);
    expect(otherPerson.rows[0]!.terms_accepted).toBe(false);
  });

  it('refuses acceptance and status checks without a live session', async () => {
    const unknown = randomBytes(32).toString('hex');
    await expect(db.query('SELECT accept_terms($1, $2)', [unknown, '2026-01'])).rejects.toMatchObject({ code: '42501' });
    const status = await db.query<{ terms_accepted: boolean }>('SELECT terms_accepted($1, $2) AS terms_accepted', [unknown, '2026-01']);
    expect(status.rows[0]!.terms_accepted).toBe(false);
  });
});
