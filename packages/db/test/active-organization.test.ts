import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0209: a person in several organizations chooses one per session, and loses it when membership ends.

describe('active organization per session (EP-0209)', () => {
  let db: PGlite;
  let orgA: string;
  let orgB: string;
  let orgC: string;
  let person: string;
  let token: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgA = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('active-a', 'A') RETURNING id")).rows[0]!.id;
    orgB = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('active-b', 'B') RETURNING id")).rows[0]!.id;
    orgC = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('active-c', 'C') RETURNING id")).rows[0]!.id;
    person = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('multi@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($3, $2, 'team_member')",
      [orgA, person, orgB],
    );
    token = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [token, person]);
  });

  const active = async () => (await db.query<{ active_organization: string | null }>('SELECT active_organization($1) AS active_organization', [token])).rows[0]!.active_organization;

  it('switches between the organizations the person belongs to', async () => {
    expect(await active()).toBeNull();
    await db.query('SELECT set_active_organization($1, $2)', [token, orgA]);
    expect(await active()).toBe(orgA);
    await db.query('SELECT set_active_organization($1, $2)', [token, orgB]);
    expect(await active()).toBe(orgB);
    await db.query('SELECT set_active_organization($1, NULL)', [token]);
    expect(await active()).toBeNull();
  });

  it('refuses to activate an organization the person does not belong to', async () => {
    await expect(db.query('SELECT set_active_organization($1, $2)', [token, orgC])).rejects.toMatchObject({ code: '42501' });
    expect(await active()).toBeNull();
  });

  it('drops the active organization as soon as the membership ends', async () => {
    await db.query('SELECT set_active_organization($1, $2)', [token, orgB]);
    await db.query('DELETE FROM memberships WHERE org_id = $1 AND user_id = $2', [orgB, person]);
    expect(await active()).toBeNull();
  });

  it('refuses to set or read the active organization without a live session', async () => {
    await db.query("UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE token_hash = $1", [token]);
    await expect(db.query('SELECT set_active_organization($1, $2)', [token, orgA])).rejects.toMatchObject({ code: '42501' });
    expect(await active()).toBeNull();
  });
});
