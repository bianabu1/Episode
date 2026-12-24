import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-1202 and EP-1213 on the database: promotion follows the environment order with the same digest; an incident follows its
// stages and cannot close without a review.

describe('platform promotion and incident records (EP-1202, EP-1213)', () => {
  let db: PGlite;
  let ownerToken: string;
  let supportToken: string;
  const digestA = `sha256:${'a'.repeat(64)}`;
  const digestB = `sha256:${'b'.repeat(64)}`;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    const owner = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('ops-owner@episode.test', 'platform_owner') RETURNING id")).rows[0]!.id;
    const support = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('ops-support@episode.test', 'platform_support') RETURNING id")).rows[0]!.id;
    ownerToken = randomBytes(32).toString('hex');
    supportToken = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [ownerToken, owner]);
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [supportToken, support]);
  });

  const promote = (env: string, digest: string) => db.query('SELECT promote_artifact($1, $2, $3)', [ownerToken, env, digest]);

  it('promotes the same digest through development, staging and production', async () => {
    await promote('development', digestA);
    await promote('staging', digestA);
    await promote('production', digestA);
    const rows = await db.query<{ environment: string }>('SELECT environment FROM artifact_promotions ORDER BY id');
    expect(rows.rows.map((r) => r.environment)).toEqual(['development', 'staging', 'production']);
  });

  it('refuses production a digest that staging did not verify, and a mutable tag', async () => {
    await promote('development', digestA);
    await promote('staging', digestA);
    await expect(promote('production', digestB)).rejects.toMatchObject({ code: '55000' });
    await expect(promote('development', 'latest')).rejects.toThrow();
    await expect(db.query('SELECT promote_artifact($1, $2, $3)', [supportToken, 'development', digestA])).rejects.toMatchObject({ code: '42501' });
  });

  it('keeps promotion history unchangeable', async () => {
    await promote('development', digestA);
    await expect(db.query("UPDATE artifact_promotions SET digest = $1", [digestB])).rejects.toMatchObject({ code: '42501' });
  });

  it('moves an incident through its stages and refuses to close it without a review', async () => {
    const id = (await db.query<{ open_incident: string }>('SELECT open_incident($1, $2) AS open_incident', [supportToken, false])).rows[0]!.open_incident;
    await db.query('SELECT advance_incident($1, $2, $3, $4)', [supportToken, id, 'triaged', 'on call']);
    await expect(db.query('SELECT advance_incident($1, $2, $3, $4)', [supportToken, id, 'resolved', 'skipped'])).rejects.toMatchObject({ code: '55000' });
    await db.query('SELECT advance_incident($1, $2, $3, $4)', [supportToken, id, 'mitigating', 'rollback']);
    await db.query('SELECT advance_incident($1, $2, $3, $4)', [supportToken, id, 'resolved', 'rolled back']);
    await db.query('SELECT advance_incident($1, $2, $3, $4)', [supportToken, id, 'reviewed', 'review held']);
    await expect(db.query('SELECT advance_incident($1, $2, $3, $4)', [supportToken, id, 'closed', 'closing'])).rejects.toMatchObject({ code: '55000' });
    await expect(db.query('SELECT record_incident_review($1, $2, $3)', [supportToken, id, 'x'])).rejects.toMatchObject({ code: '42501' });
    await db.query('SELECT record_incident_review($1, $2, $3)', [ownerToken, id, 'response was fast']);
    await db.query('SELECT advance_incident($1, $2, $3, $4)', [supportToken, id, 'closed', 'closed after review']);
    const stage = await db.query<{ stage: string }>('SELECT stage FROM incidents WHERE id = $1', [id]);
    expect(stage.rows[0]!.stage).toBe('closed');
  });

  it('marks a drill as a drill on the timeline, and keeps the timeline append-only', async () => {
    const id = (await db.query<{ open_incident: string }>('SELECT open_incident($1, $2) AS open_incident', [supportToken, true])).rows[0]!.open_incident;
    const first = await db.query<{ note: string }>('SELECT note FROM incident_timeline WHERE incident_id = $1', [id]);
    expect(first.rows[0]!.note).toBe('drill started');
    await expect(db.query('DELETE FROM incident_timeline')).rejects.toMatchObject({ code: '42501' });
  });
});
