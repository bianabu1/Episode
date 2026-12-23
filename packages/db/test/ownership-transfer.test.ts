import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0209: ownership transfer is one audited step, and the last owner cannot be removed.

describe('ownership transfer (EP-0209)', () => {
  let db: PGlite;
  let org: string;
  let owner: string;
  let admin: string;
  let outsider: string;
  let ownerToken: string;
  let adminToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('transfer-org', 'T') RETURNING id")).rows[0]!.id;
    owner = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('owner-t@example.com', 'x') RETURNING id")).rows[0]!.id;
    admin = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('admin-t@example.com', 'x') RETURNING id")).rows[0]!.id;
    outsider = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('outsider-t@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'organization_admin')",
      [org, owner, admin],
    );
    ownerToken = await tokenFor(owner);
    adminToken = await tokenFor(admin);
  });

  const roleOf = async (userId: string) =>
    (await db.query<{ role: string }>('SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2', [org, userId])).rows[0]?.role;

  it('hands ownership to another member, demotes the previous owner, and writes an audit entry', async () => {
    await db.query('SELECT transfer_ownership($1, $2, $3)', [ownerToken, org, admin]);

    expect(await roleOf(admin)).toBe('organization_owner');
    expect(await roleOf(owner)).toBe('organization_admin');
    const audit = await db.query<{ actor_user_id: string; action: string; target: string }>(
      "SELECT actor_user_id, action, target FROM audit_log WHERE action = 'membership.ownership_transferred'",
    );
    expect(audit.rows).toEqual([{ actor_user_id: owner, action: 'membership.ownership_transferred', target: admin }]);
  });

  it('refuses a transfer from anyone who is not the owner, including the new owner after the transfer', async () => {
    await expect(db.query('SELECT transfer_ownership($1, $2, $3)', [adminToken, org, owner])).rejects.toMatchObject({ code: '42501' });

    await db.query('SELECT transfer_ownership($1, $2, $3)', [ownerToken, org, admin]);
    await expect(db.query('SELECT transfer_ownership($1, $2, $3)', [ownerToken, org, owner])).rejects.toMatchObject({ code: '42501' });
  });

  it('refuses to transfer to a non-member or to the current owner', async () => {
    await expect(db.query('SELECT transfer_ownership($1, $2, $3)', [ownerToken, org, outsider])).rejects.toMatchObject({ code: 'P0002' });
    await expect(db.query('SELECT transfer_ownership($1, $2, $3)', [ownerToken, org, owner])).rejects.toMatchObject({ code: '22023' });
  });

  it('keeps the last owner in place: the sole owner cannot demote themselves directly', async () => {
    await expect(db.query('SELECT set_membership_role($1, $2, $3, $4)', [ownerToken, org, owner, 'organization_admin'])).rejects.toThrow(
      /cannot remove the last organization owner/,
    );
    expect(await roleOf(owner)).toBe('organization_owner');
  });
});
