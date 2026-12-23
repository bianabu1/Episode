import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0209: an invitation works only while it is pending and unexpired, and only once.

describe('invitation expiry (EP-0209)', () => {
  let db: PGlite;
  let org: string;
  let invitee: string;
  let inviter: string;
  let token: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('invite-org', 'I') RETURNING id")).rows[0]!.id;
    inviter = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('inviter@example.com', 'x') RETURNING id")).rows[0]!.id;
    invitee = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('invitee@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [org, inviter]);
    token = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [token, invitee]);
  });

  const invite = (expiresSql: string) =>
    db.query(
      `INSERT INTO invitations (org_id, user_id, role, invited_by, expires_at) VALUES ($1, $2, 'team_member', $3, ${expiresSql})`,
      [org, invitee, inviter],
    );
  const memberCount = async () =>
    Number((await db.query<{ count: string }>('SELECT count(*) FROM memberships WHERE org_id = $1 AND user_id = $2', [org, invitee])).rows[0]!.count);

  it('refuses an expired invitation and creates no membership', async () => {
    await invite("now() - interval '1 minute'");
    await expect(db.query('SELECT accept_invitation($1, $2)', [token, org])).rejects.toMatchObject({ code: '42501' });
    expect(await memberCount()).toBe(0);
  });

  it('accepts a pending invitation once, then refuses a second acceptance', async () => {
    await invite("now() + interval '7 days'");
    await db.query('SELECT accept_invitation($1, $2)', [token, org]);
    expect(await memberCount()).toBe(1);
    await expect(db.query('SELECT accept_invitation($1, $2)', [token, org])).rejects.toMatchObject({ code: '42501' });
  });
});
