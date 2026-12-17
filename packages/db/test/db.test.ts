import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assertLeastPrivilegeConnection, migrate, recordAudit, withTenantContext } from '../src/index.ts';

describe('database migrations and tenant isolation', () => {
  let db: PGlite;
  let orgA: string;
  let orgB: string;
  let userA: string;
  let userB: string;
  let tokenHashA: string;
  let tokenHashB: string;

  const sessionHashFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgA = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('org-a', 'A') RETURNING id")).rows[0]!.id;
    orgB = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('org-b', 'B') RETURNING id")).rows[0]!.id;
    userA = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('a@example.com', 'x') RETURNING id")).rows[0]!.id;
    userB = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('b@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($3, $4, 'team_member')", [
      orgA,
      userA,
      orgB,
      userB,
    ]);
    tokenHashA = await sessionHashFor(userA);
    tokenHashB = await sessionHashFor(userB);
  });

  afterEach(async () => {
    await db.close();
  });

  it('applies migrations once and skips them on re-run', async () => {
    expect(await migrate(db)).toEqual([]);
  });

  it('denies the application role any direct read of memberships', async () => {
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT user_id FROM memberships')),
    ).rejects.toThrow(/permission denied/);
  });

  it('writes audit entries only as the session user, inside a org they belong to', async () => {
    await withTenantContext(db, { orgId: orgA }, (tx) => recordAudit(tx, { tokenHash: tokenHashA, orgId: orgA, action: 'member.invite' }));
    const rows = await db.query<{ org_id: string; actor_user_id: string }>('SELECT org_id, actor_user_id FROM audit_log');
    expect(rows.rows).toEqual([{ org_id: orgA, actor_user_id: userA }]);
  });

  it('refuses an audit entry for a foreign org, even with a forged app.org_id', async () => {
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => recordAudit(tx, { tokenHash: tokenHashB, orgId: orgA, action: 'member.invite' })),
    ).rejects.toThrow(/not authorized/);
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT org_id FROM audit_log')),
    ).rejects.toThrow(/permission denied/);
    const rows = await db.query('SELECT org_id FROM audit_log');
    expect(rows.rows).toHaveLength(0);
  });

  it('rejects a membership role that is not in the blueprint role list', async () => {
    await expect(
      db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'superuser')", [orgA, userB]),
    ).rejects.toThrow();
  });

  it('blocks a member from promoting themselves or joining another organization', async () => {
    await expect(
      withTenantContext(db, { orgId: orgB }, (tx) =>
        tx.query("UPDATE memberships SET role = 'organization_owner' WHERE user_id = $1", [userB]),
      ),
    ).rejects.toThrow();
    await expect(
      withTenantContext(db, { orgId: orgB }, (tx) =>
        tx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [orgA, userB]),
      ),
    ).rejects.toThrow();
  });

  it('refuses to add a member directly through set_membership_role (RT-0008)', async () => {
    const outsider = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('c@example.com', 'x') RETURNING id")).rows[0]!.id;
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) =>
        tx.query("SELECT set_membership_role($1, $2, $3, 'team_member')", [tokenHashA, orgA, outsider]),
      ),
    ).rejects.toThrow(/must accept an invitation/);
    const rows = await db.query('SELECT 1 FROM memberships WHERE org_id = $1 AND user_id = $2', [orgA, outsider]);
    expect(rows.rows).toHaveLength(0);
  });

  it('adds a member only after the invitee accepts the invitation', async () => {
    await withTenantContext(db, { orgId: orgA }, (tx) =>
      tx.query("SELECT invite_member($1, $2, $3, 'team_member')", [tokenHashA, orgA, userB]),
    );
    const pending = await db.query('SELECT 1 FROM memberships WHERE org_id = $1 AND user_id = $2', [orgA, userB]);
    expect(pending.rows).toHaveLength(0);

    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT accept_invitation($1, $2)', [tokenHashA, orgA])),
    ).rejects.toThrow(/no pending invitation/);

    await withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT accept_invitation($1, $2)', [tokenHashB, orgA]));
    const joined = await db.query<{ role: string }>('SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2', [orgA, userB]);
    expect(joined.rows).toEqual([{ role: 'team_member' }]);
  });

  it('refuses an invitation from a non-admin or an owner invitation from an admin', async () => {
    await expect(
      withTenantContext(db, { orgId: orgB }, (tx) =>
        tx.query("SELECT invite_member($1, $2, $3, 'team_member')", [tokenHashB, orgB, userA]),
      ),
    ).rejects.toThrow(/not authorized to invite/);
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_admin')", [orgA, userB]);
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) =>
        tx.query("SELECT invite_member($1, $2, $3, 'organization_owner')", [tokenHashB, orgA, userA]),
      ),
    ).rejects.toThrow(/only an organization owner can invite/);
  });

  it('lets an organization owner change roles through set_membership_role', async () => {
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'team_member')", [orgA, userB]);
    await withTenantContext(db, { orgId: orgA }, (tx) =>
      tx.query("SELECT set_membership_role($1, $2, $3, 'team_leader')", [tokenHashA, orgA, userB]),
    );
    const rows = await db.query<{ role: string }>('SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2', [orgA, userB]);
    expect(rows.rows[0]?.role).toBe('team_leader');
  });

  it('refuses to demote the last organization owner', async () => {
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) =>
        tx.query("SELECT set_membership_role($1, $2, $3, 'team_member')", [tokenHashA, orgA, userA]),
      ),
    ).rejects.toThrow(/last organization owner/);
  });

  it('allows demoting an owner when another owner remains', async () => {
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [orgA, userB]);
    await withTenantContext(db, { orgId: orgA }, (tx) =>
      tx.query("SELECT set_membership_role($1, $2, $3, 'team_member')", [tokenHashA, orgA, userA]),
    );
    const rows = await db.query<{ role: string }>('SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2', [orgA, userA]);
    expect(rows.rows[0]?.role).toBe('team_member');
  });

  it('refuses set_membership_role for a caller who is not an owner or admin', async () => {
    await expect(
      withTenantContext(db, { orgId: orgB }, (tx) =>
        tx.query("SELECT set_membership_role($1, $2, $3, 'organization_owner')", [tokenHashB, orgB, userB]),
      ),
    ).rejects.toThrow(/not authorized/);
  });

  it('ignores a forged app.user_id when the session token belongs to a non-admin', async () => {
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) =>
        tx.query("SELECT set_membership_role($1, $2, $3, 'organization_owner')", [tokenHashB, orgA, userB]),
      ),
    ).rejects.toThrow(/not authorized/);
    const rows = await db.query<{ role: string }>('SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2', [orgA, userB]);
    expect(rows.rows).toHaveLength(0);
  });

  it('refuses set_membership_role with an unknown or expired session token', async () => {
    await db.query("UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE token_hash = $1", [tokenHashA]);
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) =>
        tx.query("SELECT set_membership_role($1, $2, $3, 'team_leader')", [tokenHashA, orgA, userB]),
      ),
    ).rejects.toThrow(/not authorized/);
  });

  it('keeps audit entries append-only for the application role', async () => {
    await withTenantContext(db, { orgId: orgA }, (tx) => recordAudit(tx, { tokenHash: tokenHashA, orgId: orgA, action: 'member.invite' }));
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query('DELETE FROM audit_log WHERE org_id = $1', [orgA])),
    ).rejects.toThrow();
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query("UPDATE audit_log SET action = 'x' WHERE org_id = $1", [orgA])),
    ).rejects.toThrow();
  });

  it('does not let the application role read password hashes or modify sessions directly', async () => {
    await expect(withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT password_hash FROM users'))).rejects.toThrow();
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query('UPDATE sessions SET revoked_at = now()')),
    ).rejects.toThrow();
  });

  it('does not let one organization rename or delete another', async () => {
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query("UPDATE organizations SET name = 'pwned' WHERE id = $1", [orgB])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query('DELETE FROM organizations WHERE id = $1', [orgB])),
    ).rejects.toThrow(/permission denied/);
    const rows = await db.query<{ name: string }>('SELECT name FROM organizations WHERE id = $1', [orgB]);
    expect(rows.rows).toEqual([{ name: 'B' }]);
  });

  it('refuses an admin who promotes themselves to owner or demotes an owner', async () => {
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_admin')", [orgA, userB]);
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) =>
        tx.query("SELECT set_membership_role($1, $2, $3, 'organization_owner')", [tokenHashB, orgA, userB]),
      ),
    ).rejects.toThrow(/only an organization owner/);
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) =>
        tx.query("SELECT set_membership_role($1, $2, $3, 'team_member')", [tokenHashB, orgA, userA]),
      ),
    ).rejects.toThrow(/only an organization owner/);
  });

  it('refuses a superuser login, both at session level and inside a tenant transaction (RT-0007)', async () => {
    await expect(assertLeastPrivilegeConnection(db)).rejects.toThrow(/least-privilege/);
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => assertLeastPrivilegeConnection(tx)),
    ).rejects.toThrow(/least-privilege/);
  });

  it('does not let the application role forge a session or read existing token hashes', async () => {
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) =>
        tx.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [
          randomBytes(32).toString('hex'),
          userA,
        ]),
      ),
    ).rejects.toThrow();
    await expect(withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT token_hash FROM sessions'))).rejects.toThrow();
  });

  it('does not let the application role call the login-only session minting or hash lookup functions', async () => {
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) =>
        tx.query('SELECT auth_create_session($1, $2, now() + interval \'1 hour\')', [userA, randomBytes(32).toString('hex')]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT * FROM auth_lookup_user($1)', ['a@example.com'])),
    ).rejects.toThrow(/permission denied/);
  });

  it('lets the login-only role look up a password hash and mint a session', async () => {
    const rows = await db.transaction(async (tx) => {
      await tx.query('SET LOCAL ROLE episode_auth');
      return (await tx.query<{ id: string; password_hash: string }>('SELECT * FROM auth_lookup_user($1)', ['a@example.com'])).rows;
    });
    expect(rows).toEqual([{ id: userA, password_hash: 'x' }]);
  });

  it('lists memberships for the user behind a live token, and nothing for a forged org context', async () => {
    const rows = await withTenantContext(db, { orgId: orgB }, async (tx) =>
      (await tx.query<{ org_id: string }>('SELECT org_id FROM auth_list_memberships($1)', [tokenHashA])).rows,
    );
    expect(rows.map((r) => r.org_id)).toEqual([orgA]);
    await db.query("UPDATE sessions SET revoked_at = now() WHERE token_hash = $1", [tokenHashA]);
    const revoked = await withTenantContext(db, { orgId: orgA }, (tx) =>
      tx.query('SELECT org_id FROM auth_list_memberships($1)', [tokenHashA]),
    );
    expect(revoked.rows).toHaveLength(0);
  });

  it('takes the expiry clock from the database, so a caller cannot pass an old timestamp (RT-0006)', async () => {
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query("SELECT auth_list_memberships($1, '2020-01-01')", [tokenHashA])),
    ).rejects.toThrow(/function .* does not exist/);
  });

  it('does not let the application role list or insert users directly (RT-0005)', async () => {
    await expect(withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT id FROM users'))).rejects.toThrow(/permission denied/);
    await expect(
      withTenantContext(db, { orgId: orgA }, (tx) => tx.query("INSERT INTO users (email, password_hash) VALUES ('d@example.com', 'x')")),
    ).rejects.toThrow(/permission denied/);
  });

  it('denies direct reads of organizations to the application role (RT-0009)', async () => {
    await expect(withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT name FROM organizations'))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('lists only the organizations behind a live token, even under a forged org context (RT-0009)', async () => {
    const rows = await withTenantContext(db, { orgId: orgB }, (tx) =>
      tx.query<{ name: string; role: string }>('SELECT name, role FROM auth_list_organizations($1)', [tokenHashA]),
    );
    expect(rows.rows).toEqual([{ name: 'A', role: 'organization_owner' }]);
  });

  it('creates an organization with the caller as owner and an audit entry (RT-0009)', async () => {
    const newId = await withTenantContext(db, {}, async (tx) =>
      (await tx.query<{ create_organization: string }>('SELECT create_organization($1, $2, $3)', [tokenHashA, 'org-c', 'C']))
        .rows[0]!.create_organization,
    );
    const membership = await db.query<{ role: string }>('SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2', [newId, userA]);
    expect(membership.rows).toEqual([{ role: 'organization_owner' }]);
    const audit = await db.query<{ action: string }>('SELECT action FROM audit_log WHERE org_id = $1', [newId]);
    expect(audit.rows).toEqual([{ action: 'organization.created' }]);
  });

  it('refuses to create an organization for a revoked token', async () => {
    await db.query('UPDATE sessions SET revoked_at = now() WHERE token_hash = $1', [tokenHashA]);
    await expect(
      withTenantContext(db, {}, (tx) => tx.query("SELECT create_organization($1, 'org-d', 'D')", [tokenHashA])),
    ).rejects.toThrow(/not authorized to create organizations/);
  });

  it('does not name the duplicate key in the error for a taken slug (RT-0009)', async () => {
    await expect(
      withTenantContext(db, {}, (tx) => tx.query("SELECT create_organization($1, 'org-a', 'Again')", [tokenHashA])),
    ).rejects.toThrow('organization could not be created');
  });

  describe('agency-to-client grants (EP-0205)', () => {
    let userC: string;
    let tokenHashC: string;
    let grantId: string;

    const offer = (token: string, org: string, client: string, account: string, expiresSql = "now() + interval '30 days'") =>
      withTenantContext(db, { orgId: org }, async (tx) =>
        (await tx.query<{ id: string }>(`SELECT grant_client_access($1, $2, $3, $4, ${expiresSql}) AS id`, [token, org, client, account])).rows[0]!.id,
      );
    const allowed = async (token: string, org: string, account: string): Promise<boolean> =>
      withTenantContext(db, {}, async (tx) =>
        (await tx.query<{ client_access_allowed: boolean }>('SELECT client_access_allowed($1, $2, $3)', [token, org, account])).rows[0]!
          .client_access_allowed,
      );

    beforeEach(async () => {
      userC = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('c@example.com', 'x') RETURNING id")).rows[0]!.id;
      tokenHashC = await sessionHashFor(userC);
      grantId = await offer(tokenHashA, orgA, userC, 'acme');
    });

    it('refuses client access offers from a user who is not an owner, admin, or creative manager of that agency', async () => {
      await expect(offer(tokenHashB, orgA, userC, 'other')).rejects.toThrow(/not authorized to grant client access/);
    });

    it('refuses self-grants and expiry beyond 365 days', async () => {
      await expect(offer(tokenHashA, orgA, userA, 'acme')).rejects.toThrow(/cannot grant client access to yourself/);
      await expect(offer(tokenHashA, orgA, userC, 'acme', "now() + interval '400 days'")).rejects.toThrow(/must expire within 365 days/);
    });

    it('allows nothing until the client accepts the offer', async () => {
      expect(await allowed(tokenHashC, orgA, 'acme')).toBe(false);
      const offers = await withTenantContext(db, {}, (tx) => tx.query('SELECT grant_id FROM auth_list_client_grants($1)', [tokenHashC]));
      expect(offers.rows).toEqual([{ grant_id: grantId }]);
    });

    it('refuses an accept from anyone other than the client user', async () => {
      await expect(
        withTenantContext(db, {}, (tx) => tx.query('SELECT accept_client_grant($1, $2)', [tokenHashA, grantId])),
      ).rejects.toThrow(/no pending client access to accept/);
    });

    it('allows only the accepted agency account, and nothing for other orgs or accounts', async () => {
      await withTenantContext(db, {}, (tx) => tx.query('SELECT accept_client_grant($1, $2)', [tokenHashC, grantId]));
      expect(await allowed(tokenHashC, orgA, 'acme')).toBe(true);
      expect(await allowed(tokenHashC, orgA, 'other-account')).toBe(false);
      expect(await allowed(tokenHashC, orgB, 'acme')).toBe(false);
    });

    it('denies access once the grant expires', async () => {
      await withTenantContext(db, {}, (tx) => tx.query('SELECT accept_client_grant($1, $2)', [tokenHashC, grantId]));
      await db.query("UPDATE client_grants SET created_at = now() - interval '2 days', expires_at = now() - interval '1 day' WHERE id = $1", [grantId]);
      expect(await allowed(tokenHashC, orgA, 'acme')).toBe(false);
    });

    it('denies access at once when an agency manager revokes, and refuses a revoke from another agency', async () => {
      await withTenantContext(db, {}, (tx) => tx.query('SELECT accept_client_grant($1, $2)', [tokenHashC, grantId]));
      await expect(
        withTenantContext(db, { orgId: orgB }, (tx) => tx.query('SELECT revoke_client_access($1, $2, $3)', [tokenHashB, orgB, grantId])),
      ).rejects.toThrow(/not authorized to revoke client access/);
      expect(await allowed(tokenHashC, orgA, 'acme')).toBe(true);

      await withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT revoke_client_access($1, $2, $3)', [tokenHashA, orgA, grantId]));
      expect(await allowed(tokenHashC, orgA, 'acme')).toBe(false);
    });

    it('lists no grants for a revoked session', async () => {
      await db.query('UPDATE sessions SET revoked_at = now() WHERE token_hash = $1', [tokenHashC]);
      const rows = await withTenantContext(db, {}, (tx) => tx.query('SELECT grant_id FROM auth_list_client_grants($1)', [tokenHashC]));
      expect(rows.rows).toHaveLength(0);
    });

    it('keeps the grant table closed to the application role', async () => {
      await expect(withTenantContext(db, { orgId: orgA }, (tx) => tx.query('SELECT id FROM client_grants'))).rejects.toThrow(/permission denied/);
    });

    it('ignores session-local temp tables that shadow memberships and sessions inside definer functions', async () => {
      const fakeToken = randomBytes(32).toString('hex');
      await expect(
        withTenantContext(db, { orgId: orgA }, async (tx) => {
          await tx.query('CREATE TEMP TABLE sessions (token_hash text PRIMARY KEY, user_id uuid, expires_at timestamptz, revoked_at timestamptz)');
          await tx.query('CREATE TEMP TABLE memberships (org_id uuid, user_id uuid, role text)');
          await tx.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [fakeToken, userB]);
          await tx.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [orgA, userB]);
          return tx.query('SELECT grant_client_access($1, $2, $3, $4, now() + interval \'30 days\')', [fakeToken, orgA, userC, 'shadow']);
        }),
      ).rejects.toThrow(/not authorized to grant client access/);
    });
  });
});
