import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0209: owner departure. A member may leave; the last owner must transfer ownership first.

describe('leaving an organization (EP-0209 owner departure)', () => {
  let db: PGlite;
  let org: string;
  let owner: string;
  let secondOwner: string;
  let admin: string;
  let ownerToken: string;
  let secondOwnerToken: string;
  let adminToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };
  const isMember = async (userId: string) =>
    Number((await db.query<{ count: string }>('SELECT count(*) FROM memberships WHERE org_id = $1 AND user_id = $2', [org, userId])).rows[0]!.count) === 1;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('depart-org', 'D') RETURNING id")).rows[0]!.id;
    owner = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('departing-owner@example.com', 'x') RETURNING id")).rows[0]!.id;
    secondOwner = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('second-owner@example.com', 'x') RETURNING id")).rows[0]!.id;
    admin = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('leaving-admin@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'organization_owner'), ($1, $4, 'organization_admin')",
      [org, owner, secondOwner, admin],
    );
    ownerToken = await tokenFor(owner);
    secondOwnerToken = await tokenFor(secondOwner);
    adminToken = await tokenFor(admin);
  });

  it('lets an owner leave while another owner remains, and audits the departure', async () => {
    await db.query('SELECT leave_organization($1, $2)', [ownerToken, org]);
    expect(await isMember(owner)).toBe(false);
    expect(await isMember(secondOwner)).toBe(true);
    const audit = await db.query<{ actor_user_id: string }>("SELECT actor_user_id FROM audit_log WHERE action = 'membership.left'");
    expect(audit.rows).toEqual([{ actor_user_id: owner }]);
  });

  it('refuses the last owner, who must transfer ownership first', async () => {
    await db.query('SELECT leave_organization($1, $2)', [ownerToken, org]);
    await expect(db.query('SELECT leave_organization($1, $2)', [secondOwnerToken, org])).rejects.toMatchObject({ code: 'P0001' });
    expect(await isMember(secondOwner)).toBe(true);
  });

  it('lets an admin leave without touching ownership', async () => {
    await db.query('SELECT leave_organization($1, $2)', [adminToken, org]);
    expect(await isMember(admin)).toBe(false);
  });

  it('refuses a leave from a person who is not a member, or without a live session', async () => {
    const outsider = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('outsider-d@example.com', 'x') RETURNING id")).rows[0]!.id;
    await expect(db.query('SELECT leave_organization($1, $2)', [await tokenFor(outsider), org])).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('SELECT leave_organization($1, $2)', [randomBytes(32).toString('hex'), org])).rejects.toMatchObject({ code: '42501' });
  });
});
