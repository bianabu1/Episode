import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0508: an agent resumes only on a recorded, unexpired approval for the same version and payload.

const HASH = 'a'.repeat(64);
const OTHER_HASH = 'b'.repeat(64);

describe('human approval gates (EP-0508)', () => {
  let db: PGlite;
  let org: string;
  let otherOrg: string;
  let requester: string;
  let admin: string;
  let member: string;
  let outsider: string;
  let requesterToken: string;
  let adminToken: string;
  let memberToken: string;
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
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('appr-a', 'A') RETURNING id")).rows[0]!.id;
    otherOrg = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('appr-b', 'B') RETURNING id")).rows[0]!.id;
    requester = await userNamed('requester@example.com');
    admin = await userNamed('admin@example.com');
    member = await userNamed('member@example.com');
    outsider = await userNamed('outsider@example.com');
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'organization_admin'), ($1, $4, 'team_member')",
      [org, requester, admin, member],
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [otherOrg, outsider]);
    requesterToken = await tokenFor(requester);
    adminToken = await tokenFor(admin);
    memberToken = await tokenFor(member);
    outsiderToken = await tokenFor(outsider);
  });

  const request = async (expiresSql = "now() + interval '1 hour'") =>
    (await db.query<{ id: string }>(
      `SELECT request_agent_approval($1, $2, 'task-1', 'brief_writer', 1, 'publish_asset', $3, ${expiresSql}) AS id`,
      [requesterToken, org, HASH],
    )).rows[0]!.id;
  const resumable = async (approval: string, hash = HASH, version = 1) =>
    (await db.query<{ agent_may_resume: boolean }>('SELECT agent_may_resume($1, $2, $3, $4, $5) AS agent_may_resume', [adminToken, org, approval, version, hash])).rows[0]!.agent_may_resume;

  it('refuses a requester deciding their own approval', async () => {
    const approval = await request();
    await expect(db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [requesterToken, org, approval, 'approved', 'self'])).rejects.toMatchObject({
      code: '42501',
    });
  });

  it('refuses a team member who is not an owner or admin', async () => {
    const approval = await request();
    await expect(db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [memberToken, org, approval, 'approved', 'no'])).rejects.toMatchObject({
      code: '42501',
    });
  });

  it('lets the agent resume only after an admin approves the same version and payload', async () => {
    const approval = await request();
    expect(await resumable(approval)).toBe(false);
    await db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [adminToken, org, approval, 'approved', 'ok to publish']);
    expect(await resumable(approval)).toBe(true);
    expect(await resumable(approval, OTHER_HASH)).toBe(false);
    expect(await resumable(approval, HASH, 2)).toBe(false);
  });

  it('keeps a rejected approval closed, and refuses a second decision', async () => {
    const approval = await request();
    await db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [adminToken, org, approval, 'rejected', 'no']);
    expect(await resumable(approval)).toBe(false);
    await expect(db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [adminToken, org, approval, 'approved', 'changed mind'])).rejects.toMatchObject({
      code: '55000',
    });
  });

  it('refuses a decision after expiry, and never resumes an expired approval', async () => {
    const approval = await request("now() + interval '1 second'");
    await db.query("UPDATE agent_approvals SET expires_at = now() - interval '1 minute' WHERE id = $1", [approval]);
    await expect(db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [adminToken, org, approval, 'approved', 'late'])).rejects.toMatchObject({
      code: '55000',
    });
    expect(await resumable(approval)).toBe(false);
  });

  it('refuses a person from another organization, and a direct write where the requester decides', async () => {
    const approval = await request();
    await expect(db.query('SELECT decide_agent_approval($1, $2, $3, $4, $5)', [outsiderToken, org, approval, 'approved', 'x'])).rejects.toMatchObject({
      code: '42501',
    });
    await expect(
      db.query("UPDATE agent_approvals SET status = 'approved', decided_by = requested_by, decided_at = now() WHERE id = $1", [approval]),
    ).rejects.toThrow();
  });
});
