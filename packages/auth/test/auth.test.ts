import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AuthError,
  createOrganization,
  createSession,
  getMembership,
  hashPassword,
  listOrganizations,
  login,
  registerUser,
  resolveSession,
  revokeSession,
  verifyPassword,
} from '../src/index.ts';

const PASSWORD = 'correct horse battery staple';
const TTL_HOURS = 12;
const NOW = new Date();

describe('password hashing', () => {
  it('verifies the right password and rejects a wrong one', async () => {
    const stored = await hashPassword(PASSWORD);
    expect(await verifyPassword(PASSWORD, stored)).toBe(true);
    expect(await verifyPassword('wrong password here', stored)).toBe(false);
  });

  it('rejects a malformed stored hash instead of throwing', async () => {
    expect(await verifyPassword(PASSWORD, 'not-a-hash')).toBe(false);
  });

  it('rejects passwords shorter than the policy minimum', async () => {
    await expect(hashPassword('short')).rejects.toBeInstanceOf(AuthError);
  });
});

describe('sessions and membership', () => {
  let db: PGlite;
  let userId: string;
  let orgId: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    userId = await registerUser(db, '  Owner@Example.com ', PASSWORD);
    orgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('acme', 'Acme') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_admin')", [orgId, userId]);
  });

  afterEach(async () => {
    await db.close();
  });

  it('normalizes email on registration and logs in case-insensitively', async () => {
    const session = await login(db, 'owner@example.com', PASSWORD, TTL_HOURS, NOW);
    expect(session?.userId).toBe(userId);
  });

  it('returns null for a wrong password or an unknown email', async () => {
    expect(await login(db, 'owner@example.com', 'wrong password here', TTL_HOURS, NOW)).toBeNull();
    expect(await login(db, 'nobody@example.com', PASSWORD, TTL_HOURS, NOW)).toBeNull();
  });

  it('locks an email after ten consecutive failures, even with the correct password', async () => {
    for (let i = 0; i < 10; i++) {
      expect(await login(db, 'owner@example.com', 'wrong password here', TTL_HOURS, NOW)).toBeNull();
    }
    expect(await login(db, 'owner@example.com', PASSWORD, TTL_HOURS, NOW)).toBeNull();
  });

  it('resets the failure count after a successful login', async () => {
    for (let i = 0; i < 9; i++) {
      await login(db, 'owner@example.com', 'wrong password here', TTL_HOURS, NOW);
    }
    expect((await login(db, 'owner@example.com', PASSWORD, TTL_HOURS, NOW))?.userId).toBe(userId);
    for (let i = 0; i < 9; i++) {
      await login(db, 'owner@example.com', 'wrong password here', TTL_HOURS, NOW);
    }
    expect((await login(db, 'owner@example.com', PASSWORD, TTL_HOURS, NOW))?.userId).toBe(userId);
  }, 30_000);

  it('accepts the correct password again once the lock has expired', async () => {
    for (let i = 0; i < 10; i++) {
      await login(db, 'owner@example.com', 'wrong password here', TTL_HOURS, NOW);
    }
    await db.query("UPDATE login_lockouts SET locked_until = now() - interval '1 second' WHERE email = 'owner@example.com'");
    expect((await login(db, 'owner@example.com', PASSWORD, TTL_HOURS, NOW))?.userId).toBe(userId);
  });

  it('does not count failures from an earlier window toward the lock', async () => {
    for (let i = 0; i < 9; i++) {
      await login(db, 'owner@example.com', 'wrong password here', TTL_HOURS, NOW);
    }
    await db.query("UPDATE login_lockouts SET window_start = now() - interval '16 minutes' WHERE email = 'owner@example.com'");
    await login(db, 'owner@example.com', 'wrong password here', TTL_HOURS, NOW);
    expect((await login(db, 'owner@example.com', PASSWORD, TTL_HOURS, NOW))?.userId).toBe(userId);
  });

  it('prunes failure rows idle for more than a day', async () => {
    await login(db, 'stale@example.com', 'wrong password here', TTL_HOURS, NOW);
    await db.query("UPDATE login_lockouts SET window_start = now() - interval '2 days' WHERE email = 'stale@example.com'");
    await login(db, 'owner@example.com', 'wrong password here', TTL_HOURS, NOW);
    const rows = await db.query("SELECT email FROM login_lockouts WHERE email = 'stale@example.com'");
    expect(rows.rows).toHaveLength(0);
  });

  it('stores only a hash of the session token', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    const rows = (await db.query<{ token_hash: string }>('SELECT token_hash FROM sessions')).rows;
    expect(rows[0]!.token_hash).not.toBe(token);
    expect(rows[0]!.token_hash).toHaveLength(64);
  });

  it('resolves a live session and rejects an expired one', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    expect(await resolveSession(db, token)).toBe(userId);
    await db.query("UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1", [userId]);
    expect(await resolveSession(db, token)).toBeNull();
  });

  it('rejects a revoked session immediately', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    await revokeSession(db, token);
    expect(await resolveSession(db, token)).toBeNull();
  });

  it('returns the membership role for the organization, and null outside it', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    expect(await getMembership(db, token, orgId)).toEqual({ organizationId: orgId, role: 'organization_admin' });
    const otherOrg = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('other', 'Other') RETURNING id")).rows[0]!.id;
    expect(await getMembership(db, token, otherOrg)).toBeNull();
  });

  it('gives the same generic error for a duplicate email, so registration cannot enumerate users (RT-0005)', async () => {
    await expect(registerUser(db, 'owner@example.com', PASSWORD)).rejects.toMatchObject({
      code: 'registration_failed',
      message: 'Registration could not be completed.',
    });
  });

  it('creates an organization for the token owner and lists it with the owner role', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    const newOrgId = await createOrganization(db, token, 'beta', 'Beta');
    const orgs = await listOrganizations(db, token);
    expect(orgs).toEqual(
      expect.arrayContaining([
        { id: newOrgId, slug: 'beta', name: 'Beta', role: 'organization_owner' },
        { id: orgId, slug: 'acme', name: 'Acme', role: 'organization_admin' },
      ]),
    );
  });

  it('gives a generic error for a duplicate organization slug', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    await expect(createOrganization(db, token, 'acme', 'Duplicate')).rejects.toMatchObject({
      code: 'organization_failed',
    });
  });

  it('lists nothing and refuses to create for a token that is not live', async () => {
    const dead = await createSession(db, userId, TTL_HOURS, NOW);
    await revokeSession(db, dead);
    expect(await listOrganizations(db, dead)).toEqual([]);
    await expect(createOrganization(db, dead, 'gamma', 'Gamma')).rejects.toThrow(/not authorized/);
  });
});
