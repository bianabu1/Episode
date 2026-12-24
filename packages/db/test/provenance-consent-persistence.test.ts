import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0607 and EP-0612 on the database: provenance is write-once and traceable; a likeness or voice needs an active consent.

describe('persistent provenance and consent (EP-0607, EP-0612)', () => {
  let db: PGlite;
  let org: string;
  let member: string;
  let viewer: string;
  let memberToken: string;
  let viewerToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };
  const userNamed = async (email: string) => (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('prov-a', 'A') RETURNING id")).rows[0]!.id;
    member = await userNamed('prov-owner@example.com');
    viewer = await userNamed('prov-viewer@example.com');
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'client_viewer')", [org, member, viewer]);
    memberToken = await tokenFor(member);
    viewerToken = await tokenFor(viewer);
  });

  const recordAsset = (token: string, asset: string) =>
    db.query(
      'SELECT record_provenance($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)',
      [token, org, asset, 'task-1', 'run-1', 'provider-a', 'model-v2', 'prompt:p-42', '{"seed":7}', 120_000, 'commercial', null, []],
    );

  it('records provenance once, and traces an asset to its task and run', async () => {
    await recordAsset(memberToken, 'asset-1');
    const trace = await db.query<{ task_id: string; run_id: string }>('SELECT task_id, run_id FROM trace_asset($1, $2, $3)', [memberToken, org, 'asset-1']);
    expect(trace.rows).toEqual([{ task_id: 'task-1', run_id: 'run-1' }]);
    await expect(recordAsset(memberToken, 'asset-1')).rejects.toThrow();
  });

  it('refuses to change or delete provenance once written', async () => {
    await recordAsset(memberToken, 'asset-2');
    await expect(db.query("UPDATE provenance_records SET run_id = 'run-9'")).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('DELETE FROM provenance_records')).rejects.toMatchObject({ code: '42501' });
  });

  it('lets only writers record provenance', async () => {
    await expect(recordAsset(viewerToken, 'asset-3')).rejects.toMatchObject({ code: '42501' });
  });

  it('blocks a likeness until an active consent exists, and stops once it is revoked', async () => {
    const check = () => db.query<{ consent_active: boolean }>('SELECT consent_active($1, $2, $3, $4, $5) AS consent_active', [memberToken, org, 'person-1', 'likeness', 'episode:s1']).then((r) => r.rows[0]!.consent_active);
    expect(await check()).toBe(false);

    const granted = await db.query<{ grant_consent: string }>(
      "SELECT grant_consent($1, $2, $3, $4, $5, now() + interval '30 days') AS grant_consent",
      [memberToken, org, 'person-1', 'likeness', 'episode:s1'],
    );
    expect(await check()).toBe(true);

    await db.query('SELECT revoke_consent($1, $2, $3)', [memberToken, org, granted.rows[0]!.grant_consent]);
    expect(await check()).toBe(false);
  });

  it('does not let a viewer record consent', async () => {
    await expect(
      db.query("SELECT grant_consent($1, $2, $3, $4, $5, now() + interval '30 days')", [viewerToken, org, 'person-1', 'voice', 'ad:spring']),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
