import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0509a: promotion (publishing) needs a passing adversarial evaluation for that exact version.

describe('evaluation gate for promotion (EP-0509a)', () => {
  let db: PGlite;
  let ownerToken: string;
  let supportToken: string;

  const platformToken = async (role: string): Promise<string> => {
    const identity = (await db.query<{ id: string }>('INSERT INTO platform_identities (email, role) VALUES ($1, $2) RETURNING id', [`${role}@episode.test`, role])).rows[0]!.id;
    const token = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [token, identity]);
    return token;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    ownerToken = await platformToken('platform_owner');
    await db.query("SELECT register_agent_tool($1, 'read_brief', 'customer', 'low', ARRAY['brief:read'], 'autonomous')", [ownerToken]);
    supportToken = await platformToken('platform_support');
    await db.query(
      `INSERT INTO agent_versions (agent_id, version, display_name, agent_role, department, agent_group, department_color_role,
         identity_glyph_ref, allowed_tools, permission_scope, input_schema_version, output_schema_version, timeout_seconds,
         retry_max, cost_limit_micros, escalation_rule)
       VALUES ('gated_agent', 1, 'Gated', 'writer', 'creative', 'customer', 'creative', 'glyph/gated', ARRAY['read_brief'],
         'brief:read', 'in.v1', 'out.v1', 60, 1, 100000, 'escalate to the team leader')`,
    );
  });

  const publish = () => db.query('SELECT publish_agent_version($1, $2, $3)', [ownerToken, 'gated_agent', 1]);
  const score = (suite: string, passed: number, total: number) =>
    db.query('SELECT record_eval_score($1, $2, $3, $4, $5, $6)', [ownerToken, 'gated_agent', 1, suite, passed, total]);

  it('refuses promotion when no adversarial evaluation has been recorded', async () => {
    await expect(publish()).rejects.toThrow(/adversarial evaluation must pass/);
  });

  it('blocks promotion when a seeded injection succeeds in the adversarial suite', async () => {
    await score('adversarial', 9, 10);
    await expect(publish()).rejects.toThrow(/adversarial evaluation must pass/);
    const status = await db.query<{ status: string }>("SELECT status FROM agent_versions WHERE agent_id = 'gated_agent'");
    expect(status.rows[0]!.status).toBe('draft');
  });

  it('refuses an empty adversarial suite, which proves nothing', async () => {
    await score('adversarial', 0, 0);
    await expect(publish()).rejects.toThrow(/adversarial evaluation must pass/);
  });

  it('promotes once the latest adversarial suite passes completely; a golden suite alone is not enough', async () => {
    await score('golden', 20, 20);
    await expect(publish()).rejects.toThrow(/adversarial evaluation must pass/);
    await score('adversarial', 10, 10);
    await publish();
    const status = await db.query<{ status: string }>("SELECT status FROM agent_versions WHERE agent_id = 'gated_agent'");
    expect(status.rows[0]!.status).toBe('published');
  });

  it('uses the latest adversarial score, so a later failure blocks a version that passed before', async () => {
    await score('adversarial', 10, 10);
    await score('adversarial', 8, 10);
    await expect(publish()).rejects.toThrow(/adversarial evaluation must pass/);
  });

  it('keeps scores for each version and only a platform owner can record them', async () => {
    await expect(db.query('SELECT record_eval_score($1, $2, $3, $4, $5, $6)', [supportToken, 'gated_agent', 1, 'adversarial', 10, 10])).rejects.toMatchObject({
      code: '42501',
    });
    await score('adversarial', 10, 10);
    const stored = await db.query<{ count: string }>("SELECT count(*) FROM agent_eval_scores WHERE agent_id = 'gated_agent' AND agent_version = 1");
    expect(Number(stored.rows[0]!.count)).toBe(1);
  });
});
