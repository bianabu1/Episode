import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { type GenerationRequest } from '../src/providers/adapter-contract.ts';
import { runWithFallback } from '../src/providers/fallback-chain.ts';
import { candidate, fallbackInput } from './support/provider-fixtures.ts';

// Item 2: a likeness or voice generation is refused before any provider is called unless the database holds an active consent for the
// same subject, kind and scope. The check uses the real consent_active function.

describe('consent preflight in the generation path (EP-0612)', () => {
  let db: PGlite;
  let org: string;
  let token: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    org = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('gen-a', 'A') RETURNING id")).rows[0]!.id;
    const owner = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('gen-owner@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [org, owner]);
    token = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [token, owner]);
    await db.query("SELECT grant_consent($1, $2, 'person-1', 'likeness', 'episode:s1', now() + interval '1 day')", [token, org]);
  });

  const preflight = async (request: GenerationRequest): Promise<string | null> => {
    if (!request.likeness) return null;
    const { subjectId, kind, scope } = request.likeness;
    const result = await db.query<{ ok: boolean }>('SELECT consent_active($1, $2, $3, $4, $5) AS ok', [token, org, subjectId, kind, scope]);
    return result.rows[0]!.ok ? null : `no active ${kind} consent for ${subjectId}`;
  };

  const run = (request: GenerationRequest, calls: string[]) =>
    runWithFallback({
      ...fallbackInput([candidate('primary', 10, async (req) => {
        calls.push(req.idempotencyKey);
        return { jobId: `job-${calls.length}` };
      })]),
      request,
      preflight,
    });

  it('refuses a likeness without consent before any provider call', async () => {
    const calls: string[] = [];
    const result = await run({ idempotencyKey: 'k1', prompt: 'a host', likeness: { subjectId: 'person-2', kind: 'likeness', scope: 'episode:s1' } }, calls);
    expect(result.result).toEqual({ status: 'failed', stop: 'preflight_refused' });
    expect(calls).toEqual([]);
  });

  it('allows a likeness with an active consent for the same subject, kind and scope', async () => {
    const calls: string[] = [];
    const result = await run({ idempotencyKey: 'k2', prompt: 'a host', likeness: { subjectId: 'person-1', kind: 'likeness', scope: 'episode:s1' } }, calls);
    expect(result.result).toMatchObject({ status: 'succeeded' });
    expect(calls).toHaveLength(1);
  });

  it('refuses a cloned voice when only a likeness consent exists, and a generation with no person in it is not checked', async () => {
    const calls: string[] = [];
    expect((await run({ idempotencyKey: 'k3', prompt: 'a voice', likeness: { subjectId: 'person-1', kind: 'voice', scope: 'episode:s1' } }, calls)).result).toEqual({
      status: 'failed',
      stop: 'preflight_refused',
    });
    expect((await run({ idempotencyKey: 'k4', prompt: 'a product spin' }, calls)).result).toMatchObject({ status: 'succeeded' });
  });

  it('refuses again once the consent is revoked', async () => {
    const id = (await db.query<{ id: string }>("SELECT id FROM consent_records WHERE subject_id = 'person-1'")).rows[0]!.id;
    await db.query('SELECT revoke_consent($1, $2, $3)', [token, org, id]);
    const calls: string[] = [];
    expect((await run({ idempotencyKey: 'k5', prompt: 'a host', likeness: { subjectId: 'person-1', kind: 'likeness', scope: 'episode:s1' } }, calls)).result).toEqual({
      status: 'failed',
      stop: 'preflight_refused',
    });
    expect(calls).toEqual([]);
  });
});
