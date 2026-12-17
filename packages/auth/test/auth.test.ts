import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AuthError,
  createSession,
  getMembership,
  hashPassword,
  login,
  registerUser,
  resolveSession,
  revokeSession,
  verifyPassword,
} from '../src/index.ts';

const PASSWORD = 'correct horse battery staple';
const TTL_HOURS = 12;
const NOW = new Date('2026-01-01T00:00:00Z');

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

  it('stores only a hash of the session token', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    const rows = (await db.query<{ token_hash: string }>('SELECT token_hash FROM sessions')).rows;
    expect(rows[0]!.token_hash).not.toBe(token);
    expect(rows[0]!.token_hash).toHaveLength(64);
  });

  it('resolves a live session and rejects an expired one', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    expect(await resolveSession(db, token, new Date(NOW.getTime() + 60_000))).toBe(userId);
    const afterExpiry = new Date(NOW.getTime() + (TTL_HOURS + 1) * 60 * 60 * 1000);
    expect(await resolveSession(db, token, afterExpiry)).toBeNull();
  });

  it('rejects a revoked session immediately', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    await revokeSession(db, token, NOW);
    expect(await resolveSession(db, token, NOW)).toBeNull();
  });

  it('returns the membership role for the organization, and null outside it', async () => {
    const token = await createSession(db, userId, TTL_HOURS, NOW);
    expect(await getMembership(db, token, orgId, NOW)).toEqual({ organizationId: orgId, role: 'organization_admin' });
    const otherOrg = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('other', 'Other') RETURNING id")).rows[0]!.id;
    expect(await getMembership(db, token, otherOrg, NOW)).toBeNull();
  });
});
