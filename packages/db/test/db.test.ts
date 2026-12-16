import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate, recordAudit, withTenantContext } from '../src/index.ts';

describe('database migrations and tenant isolation', () => {
  let db: PGlite;
  let orgA: string;
  let orgB: string;
  let userA: string;
  let userB: string;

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
  });

  afterEach(async () => {
    await db.close();
  });

  it('applies migrations once and skips them on re-run', async () => {
    expect(await migrate(db)).toEqual([]);
  });

  it('hides every membership when no tenant context is set', async () => {
    const rows = await withTenantContext(db, {}, async (tx) => (await tx.query('SELECT * FROM memberships')).rows);
    expect(rows).toHaveLength(0);
  });

  it('shows only the active organization and the signed-in user own memberships', async () => {
    const rows = await withTenantContext(db, { orgId: orgA, userId: userA }, async (tx) =>
      (await tx.query<{ org_id: string }>('SELECT org_id FROM memberships')).rows,
    );
    expect(rows.map((r) => r.org_id)).toEqual([orgA]);
  });

  it('keeps audit entries inside their own organization', async () => {
    await recordAudit(db, { orgId: orgA, actorUserId: userA, action: 'member.invite' });
    await recordAudit(db, { orgId: orgB, actorUserId: userB, action: 'member.invite' });
    const rows = await withTenantContext(db, { orgId: orgB }, async (tx) =>
      (await tx.query<{ org_id: string }>('SELECT org_id FROM audit_log')).rows,
    );
    expect(rows.map((r) => r.org_id)).toEqual([orgB]);
  });

  it('rejects a membership role that is not in the blueprint role list', async () => {
    await expect(
      db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'superuser')", [orgA, userB]),
    ).rejects.toThrow();
  });
});
