import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0904 and EP-0905 on the database: duplicates write once, the database refuses over-spending, and entries are append-only.

describe('persistent credit ledger (EP-0904, EP-0905)', () => {
  let db: PGlite;
  let org: string;
  let member: string;
  let viewer: string;
  let outsider: string;
  let memberToken: string;
  let viewerToken: string;
  let outsiderToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };
  const userNamed = async (email: string) => (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('ledger-a', 'A') RETURNING id")).rows[0]!.id;
    const otherOrg = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('ledger-b', 'B') RETURNING id")).rows[0]!.id;
    member = await userNamed('ledger-owner@example.com');
    viewer = await userNamed('ledger-viewer@example.com');
    outsider = await userNamed('ledger-outsider@example.com');
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'client_viewer')", [org, member, viewer]);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [otherOrg, outsider]);
    memberToken = await tokenFor(member);
    viewerToken = await tokenFor(viewer);
    outsiderToken = await tokenFor(outsider);
  });

  const record = (token: string, type: string, pool: string, amount: number, reservation: string | null, key: string) =>
    db.query<{ record_credit_entry: string }>('SELECT record_credit_entry($1, $2, $3, $4, $5, $6, $7, $8) AS record_credit_entry', [token, org, type, pool, amount, reservation, 'job-1', key]);
  const available = (token: string, pool = 'purchased') =>
    db.query<{ credit_available: number }>('SELECT credit_available($1, $2, $3)::int AS credit_available', [token, org, pool]).then((r) => r.rows[0]!.credit_available);

  it('derives balances from entries and writes a repeated request once', async () => {
    const first = await record(memberToken, 'grant', 'purchased', 100, null, 'grant-1');
    const again = await record(memberToken, 'grant', 'purchased', 100, null, 'grant-1');
    expect(again.rows[0]!.record_credit_entry).toBe(first.rows[0]!.record_credit_entry);
    expect(await available(memberToken)).toBe(100);
  });

  it('refuses a reservation larger than the available balance, and writes nothing for it', async () => {
    await record(memberToken, 'grant', 'purchased', 50, null, 'grant-2');
    const reservation = randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    await expect(record(memberToken, 'reserve', 'purchased', 60, reservation, 'res-big')).rejects.toMatchObject({ code: 'P0003' });
    expect(await available(memberToken)).toBe(50);
  });

  it('refuses to consume or release more than the reservation still holds', async () => {
    await record(memberToken, 'grant', 'purchased', 50, null, 'grant-3');
    const reservation = '6b3c6f2e-1b7a-4f6e-9d0a-2a1f5c3e8b11';
    await record(memberToken, 'reserve', 'purchased', 20, reservation, 'res-1');
    await expect(record(memberToken, 'consume', 'purchased', 21, reservation, 'cons-big')).rejects.toMatchObject({ code: 'P0003' });
    await record(memberToken, 'consume', 'purchased', 12, reservation, 'cons-1');
    await record(memberToken, 'release', 'purchased', 8, reservation, 'rel-1');
    expect(await available(memberToken)).toBe(38);
  });

  it('lets only members who can write record credits, and only members read the balance', async () => {
    await expect(record(viewerToken, 'grant', 'purchased', 10, null, 'v-grant')).rejects.toMatchObject({ code: '42501' });
    await expect(record(outsiderToken, 'grant', 'purchased', 10, null, 'o-grant')).rejects.toMatchObject({ code: '42501' });
    expect(await available(viewerToken)).toBe(0);
    await expect(db.query('SELECT credit_available($1, $2, $3)', [outsiderToken, org, 'purchased'])).rejects.toMatchObject({ code: '42501' });
  });

  it('is append-only: an entry cannot be changed or deleted', async () => {
    await record(memberToken, 'grant', 'purchased', 10, null, 'grant-4');
    await expect(db.query("UPDATE credit_ledger_entries SET amount = 1000")).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('DELETE FROM credit_ledger_entries')).rejects.toMatchObject({ code: '42501' });
  });
});
