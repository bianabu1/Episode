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

  it('refuses UPDATE, DELETE and TRUNCATE on audit entries for every role (EP-0207)', async () => {
    await withTenantContext(db, { orgId: orgA }, (tx) => recordAudit(tx, { tokenHash: tokenHashA, orgId: orgA, action: 'member.invite' }));
    await expect(db.query("UPDATE audit_log SET action = 'x'")).rejects.toThrow(/append-only/);
    await expect(db.query('DELETE FROM audit_log')).rejects.toThrow(/append-only/);
    await expect(db.query('TRUNCATE audit_log')).rejects.toThrow(/append-only/);
    const rows = await db.query<{ action: string }>('SELECT action FROM audit_log');
    expect(rows.rows).toEqual([{ action: 'member.invite' }]);
  });

  it('stores the supplied correlation id, or generates one when none is given (EP-0207)', async () => {
    const correlationId = '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b';
    await withTenantContext(db, { orgId: orgA }, (tx) =>
      recordAudit(tx, { tokenHash: tokenHashA, orgId: orgA, action: 'member.invite', correlationId }),
    );
    await withTenantContext(db, { orgId: orgA }, (tx) => recordAudit(tx, { tokenHash: tokenHashA, orgId: orgA, action: 'member.invite' }));
    const rows = await db.query<{ correlation_id: string }>('SELECT correlation_id FROM audit_log ORDER BY id');
    expect(rows.rows[0]!.correlation_id).toBe(correlationId);
    expect(rows.rows[1]!.correlation_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(rows.rows[1]!.correlation_id).not.toBe(correlationId);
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

  describe('platform administration (EP-0206)', () => {
    const platformQuery = <T extends object>(sql: string, params: unknown[]) =>
      withTenantContext(db, {}, (tx) => tx.query<T>(sql, params));
    const grantSupport = (identityId: string, expiresSql = "now() + interval '24 hours'") =>
      withTenantContext(db, {}, (tx) =>
        tx.query<{ id: string }>(`SELECT customer_grant_support_access($1, $2, $3, 'Ticket 123', ${expiresSql}) AS id`, [tokenHashA, orgA, identityId]),
      );
    const identity = async (email: string, role: string): Promise<string> =>
      (await db.query<{ id: string }>('INSERT INTO platform_identities (email, role) VALUES ($1, $2) RETURNING id', [email, role])).rows[0]!.id;
    const platformSession = async (identityId: string, reauthSql = 'now()'): Promise<string> => {
      const hash = randomBytes(32).toString('hex');
      await db.query(
        `INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', ${reauthSql})`,
        [hash, identityId],
      );
      return hash;
    };

    let supportId: string;
    let agentId: string;
    let ownerId: string;
    let supportToken: string;
    let ownerToken: string;

    beforeEach(async () => {
      supportId = await identity('support@episode.test', 'platform_support');
      agentId = await identity('agent@episode.test', 'platform_agent');
      ownerId = await identity('owner@episode.test', 'platform_owner');
      supportToken = await platformSession(supportId);
      ownerToken = await platformSession(ownerId);
    });

    it('does not resolve a customer token as a platform session', async () => {
      const rows = await platformQuery('SELECT actor_id FROM platform_resolve_session($1)', [tokenHashA]);
      expect(rows.rows).toHaveLength(0);
      const owner = await db.query<{ customer_owner_user: string | null }>('SELECT customer_owner_user($1, $2)', [supportToken, orgA]);
      expect(owner.rows[0]!.customer_owner_user).toBeNull();
    });

    it('denies tenant reads to support staff with no grant', async () => {
      await expect(platformQuery('SELECT * FROM platform_view_organization($1, $2)', [supportToken, orgA])).rejects.toThrow(
        /no active support access/,
      );
    });

    it('lets support staff read a tenant under a customer grant, and audits the read', async () => {
      await grantSupport(supportId);
      const rows = await platformQuery<{ slug: string }>('SELECT * FROM platform_view_organization($1, $2)', [supportToken, orgA]);
      expect(rows.rows).toEqual([expect.objectContaining({ slug: 'org-a' })]);
      const audit = await db.query<{ action: string }>("SELECT action FROM platform_audit_log WHERE action = 'tenant.read'");
      expect(audit.rows).toHaveLength(1);
    });

    it('ends support access at expiry and at once on customer revoke', async () => {
      const grant = (await grantSupport(supportId, "now() + interval '1 hour'")).rows[0]!.id;
      await db.query("UPDATE support_access_grants SET created_at = now() - interval '2 hours', expires_at = now() - interval '1 minute' WHERE id = $1", [grant]);
      await expect(platformQuery('SELECT * FROM platform_view_organization($1, $2)', [supportToken, orgA])).rejects.toThrow(/no active support access/);

      const second = (await grantSupport(supportId)).rows[0]!.id;
      await withTenantContext(db, {}, (tx) => tx.query('SELECT customer_revoke_support_access($1, $2, $3)', [tokenHashA, orgA, second]));
      await expect(platformQuery('SELECT * FROM platform_view_organization($1, $2)', [supportToken, orgA])).rejects.toThrow(/no active support access/);
    });

    it('refuses tenant access for agent, finance and engineering roles', async () => {
      const finance = await identity('finance@episode.test', 'platform_finance');
      const engineering = await identity('eng@episode.test', 'platform_engineering');
      for (const id of [agentId, finance, engineering]) {
        await expect(grantSupport(id)).rejects.toThrow(/cannot receive tenant support access/);
      }
    });

    it('refuses a grant from anyone who is not the organization owner', async () => {
      await expect(
        withTenantContext(db, {}, (tx) =>
          tx.query("SELECT customer_grant_support_access($1, $2, $3, 'Ticket', now() + interval '1 hour')", [tokenHashB, orgA, supportId]),
        ),
      ).rejects.toThrow(/only the organization owner/);
    });

    it('limits customer support grants to 72 hours', async () => {
      await expect(grantSupport(supportId, "now() + interval '100 hours'")).rejects.toThrow(/within 72 hours/);
    });

    it('allows break-glass only for a recently re-authenticated owner with a reason', async () => {
      const stale = await platformSession(ownerId, "now() - interval '10 minutes'");
      await expect(platformQuery('SELECT platform_request_break_glass($1, $2, $3)', [stale, orgA, 'Outage investigation'])).rejects.toThrow(
        /recent re-authentication/,
      );
      await expect(platformQuery('SELECT platform_request_break_glass($1, $2, $3)', [ownerToken, orgA, 'short'])).rejects.toThrow(
        /at least 10 characters/,
      );
      await expect(platformQuery('SELECT platform_request_break_glass($1, $2, $3)', [supportToken, orgA, 'Outage investigation'])).rejects.toThrow(
        /not authorized for emergency access/,
      );

      const grant = await platformQuery<{ id: string }>('SELECT platform_request_break_glass($1, $2, $3) AS id', [ownerToken, orgA, 'Outage investigation']);
      const row = await db.query<{ kind: string; ttl_minutes: number }>(
        "SELECT kind, extract(epoch FROM expires_at - created_at)::int / 60 AS ttl_minutes FROM support_access_grants WHERE id = $1",
        [grant.rows[0]!.id],
      );
      expect(row.rows[0]).toEqual({ kind: 'break_glass', ttl_minutes: 60 });
      await expect(platformQuery('SELECT * FROM platform_view_organization($1, $2)', [ownerToken, orgA])).resolves.toMatchObject({
        rows: [expect.objectContaining({ slug: 'org-a' })],
      });
    });

    it('alerts every organization owner when break-glass access is granted', async () => {
      const grant = await platformQuery<{ id: string }>('SELECT platform_request_break_glass($1, $2, $3) AS id', [ownerToken, orgA, 'Outage investigation']);
      const alerts = await withTenantContext(db, {}, (tx) =>
        tx.query<{ kind: string; grant_id: string }>('SELECT kind, grant_id FROM list_security_alerts($1, $2)', [tokenHashA, orgA]),
      );
      expect(alerts.rows).toEqual([{ kind: 'break_glass_access', grant_id: grant.rows[0]!.id }]);
      await expect(
        withTenantContext(db, {}, (tx) => tx.query('SELECT * FROM list_security_alerts($1, $2)', [tokenHashB, orgA])),
      ).rejects.toThrow(/organization owner/);
    });

    it('lists only the tenants a platform identity can currently reach', async () => {
      await grantSupport(supportId);
      const listed = await platformQuery<{ slug: string }>('SELECT slug FROM platform_list_granted_organizations($1)', [supportToken]);
      expect(listed.rows).toEqual([{ slug: 'org-a' }]);
      const none = await platformQuery('SELECT slug FROM platform_list_granted_organizations($1)', [ownerToken]);
      expect(none.rows).toHaveLength(0);
    });

    it('refuses platform sessions that last longer than 12 hours', async () => {
      await expect(
        db.query("SELECT platform_create_session($1, $2, now() + interval '13 hours')", [supportId, randomBytes(32).toString('hex')]),
      ).rejects.toThrow();
    });

    it('refuses UPDATE, DELETE and TRUNCATE on platform audit entries, even when triggers are replicated away (RT-0014)', async () => {
      await db.query("INSERT INTO platform_audit_log (action) VALUES ('test.seed')");
      await expect(db.query("UPDATE platform_audit_log SET action = 'forged'")).rejects.toThrow(/append-only/);
      await expect(db.query('DELETE FROM platform_audit_log')).rejects.toThrow(/append-only/);
      await expect(db.query('TRUNCATE platform_audit_log')).rejects.toThrow(/append-only/);
      await db.query('SET session_replication_role = replica');
      try {
        await expect(db.query("UPDATE platform_audit_log SET action = 'forged'")).rejects.toThrow(/append-only/);
        await expect(db.query('DELETE FROM platform_audit_log')).rejects.toThrow(/append-only/);
        await expect(db.query('TRUNCATE platform_audit_log')).rejects.toThrow(/append-only/);
      } finally {
        await db.query('SET session_replication_role = origin');
      }
    });

    it('records each platform session mint and revoke, and ends the session on revoke (RT-0012, RT-0015)', async () => {
      const hash = randomBytes(32).toString('hex');
      await db.query("SELECT platform_create_session($1, $2, now() + interval '4 hours')", [supportId, hash]);
      const minted = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM platform_audit_log WHERE action = 'platform.session_created' AND actor_identity_id = $1", [supportId]);
      expect(minted.rows[0]!.n).toBe(1);

      await db.query('SELECT platform_revoke_session($1)', [hash]);
      const live = await platformQuery('SELECT actor_id FROM platform_resolve_session($1)', [hash]);
      expect(live.rows).toHaveLength(0);
      const revoked = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM platform_audit_log WHERE action = 'platform.session_revoked'");
      expect(revoked.rows[0]!.n).toBe(1);
      await expect(db.query('SELECT platform_revoke_session($1)', [hash])).rejects.toThrow(/no live platform session/);
    });

    it('limits break-glass to two grants per identity and four per tenant in 24 hours (RT-0013)', async () => {
      const secondOwner = await identity('owner2@episode.test', 'platform_owner');
      const thirdAdmin = await identity('admin3@episode.test', 'platform_administrator');
      const secondOwnerToken = await platformSession(secondOwner);
      const thirdAdminToken = await platformSession(thirdAdmin);
      const reason = 'Outage investigation';
      await platformQuery('SELECT platform_request_break_glass($1, $2, $3)', [ownerToken, orgA, reason]);
      await platformQuery('SELECT platform_request_break_glass($1, $2, $3)', [ownerToken, orgA, reason]);
      await expect(platformQuery('SELECT platform_request_break_glass($1, $2, $3)', [ownerToken, orgA, reason])).rejects.toThrow(
        /limit reached for this identity/,
      );
      await platformQuery('SELECT platform_request_break_glass($1, $2, $3)', [secondOwnerToken, orgA, reason]);
      await platformQuery('SELECT platform_request_break_glass($1, $2, $3)', [secondOwnerToken, orgA, reason]);
      await expect(platformQuery('SELECT platform_request_break_glass($1, $2, $3)', [thirdAdminToken, orgA, reason])).rejects.toThrow(
        /limit reached for this organization/,
      );
    });

    it('stops tenant access once the identity no longer holds a tenant-access role (RT-0018)', async () => {
      await grantSupport(supportId);
      await db.query("UPDATE platform_identities SET role = 'platform_agent' WHERE id = $1", [supportId]);
      await expect(platformQuery('SELECT * FROM platform_view_organization($1, $2)', [supportToken, orgA])).rejects.toThrow(
        /no active support access/,
      );
      const listed = await platformQuery('SELECT slug FROM platform_list_granted_organizations($1)', [supportToken]);
      expect(listed.rows).toHaveLength(0);
    });

    it('writes a tenant-side audit row that names the platform identity on each tenant read (RT-0016)', async () => {
      await grantSupport(supportId);
      await platformQuery('SELECT * FROM platform_view_organization($1, $2)', [supportToken, orgA]);
      const rows = await db.query<{ action: string; target: string }>(
        "SELECT action, target FROM audit_log WHERE org_id = $1 AND action = 'tenant.read'",
        [orgA],
      );
      expect(rows.rows).toEqual([expect.objectContaining({ target: `organization read by platform identity ${supportId}` })]);
    });
  });
});
