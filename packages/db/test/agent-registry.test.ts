import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0501, EP-0501a: an agent cannot be published without a complete contract, and a published version
// cannot change.

const complete = {
  display_name: 'Brief Writer',
  agent_role: 'writer',
  department: 'creative',
  agent_group: 'customer',
  department_color_role: 'creative',
  identity_glyph_ref: 'glyph/brief-writer',
  allowed_tools: ['read_brief'],
  permission_scope: 'brief:read',
  input_schema_version: 'in.v1',
  output_schema_version: 'out.v1',
  timeout_seconds: 120,
  retry_max: 2,
  cost_limit_micros: 500000,
  escalation_rule: 'escalate to the team leader after one failed attempt',
};

describe('agent registry contract (EP-0501, EP-0501a)', () => {
  let db: PGlite;
  let ownerToken: string;
  let supportToken: string;

  const platformToken = async (role: string): Promise<string> => {
    const identity = (await db.query<{ id: string }>('INSERT INTO platform_identities (email, role) VALUES ($1, $2) RETURNING id', [
      `${role}@episode.test`,
      role,
    ])).rows[0]!.id;
    const token = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [
      token,
      identity,
    ]);
    return token;
  };

  const draft = async (overrides: Partial<Record<string, unknown>> = {}, version = 1) => {
    const row = { ...complete, ...overrides };
    await db.query(
      `INSERT INTO agent_versions (agent_id, version, display_name, agent_role, department, agent_group, department_color_role,
         identity_glyph_ref, allowed_tools, permission_scope, input_schema_version, output_schema_version, timeout_seconds,
         retry_max, cost_limit_micros, escalation_rule)
       VALUES ('brief_writer', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        version,
        row.display_name,
        row.agent_role,
        row.department,
        row.agent_group,
        row.department_color_role,
        row.identity_glyph_ref,
        row.allowed_tools,
        row.permission_scope,
        row.input_schema_version,
        row.output_schema_version,
        row.timeout_seconds,
        row.retry_max,
        row.cost_limit_micros,
        row.escalation_rule,
      ],
    );
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    ownerToken = await platformToken('platform_owner');
    await db.query("SELECT register_agent_tool($1, 'read_brief', 'customer', 'low', ARRAY['brief:read'], 'autonomous')", [ownerToken]);
    supportToken = await platformToken('platform_support');
  });

  it('refuses to publish a draft with missing contract fields, and names them', async () => {
    await draft({ cost_limit_micros: null, escalation_rule: null });
    await db.query("SELECT record_eval_score($1, 'brief_writer', 1, 'adversarial', 5, 5)", [ownerToken]);
    await expect(db.query('SELECT publish_agent_version($1, $2, $3)', [ownerToken, 'brief_writer', 1])).rejects.toThrow(
      /cost_limit_micros, escalation_rule/,
    );
    const status = await db.query<{ status: string }>("SELECT status FROM agent_versions WHERE agent_id = 'brief_writer'");
    expect(status.rows[0]!.status).toBe('draft');
  });

  it('refuses a direct insert marked published when the contract is incomplete', async () => {
    await expect(
      db.query(
        "INSERT INTO agent_versions (agent_id, version, status, published_at) VALUES ('brief_writer', 1, 'published', now())",
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('publishes a complete contract for a platform owner, then refuses any change or removal', async () => {
    await draft();
    await db.query("SELECT record_eval_score($1, 'brief_writer', 1, 'adversarial', 5, 5)", [ownerToken]);
    await db.query('SELECT publish_agent_version($1, $2, $3)', [ownerToken, 'brief_writer', 1]);

    await expect(db.query("UPDATE agent_versions SET permission_scope = 'everything'")).rejects.toThrow(/immutable/);
    await expect(db.query('DELETE FROM agent_versions')).rejects.toThrow(/immutable/);
    const stored = await db.query<{ permission_scope: string; status: string }>(
      "SELECT permission_scope, status FROM agent_versions WHERE agent_id = 'brief_writer'",
    );
    expect(stored.rows[0]).toEqual({ permission_scope: 'brief:read', status: 'published' });
  });

  it('lets a new version be published alongside an existing one, without touching it', async () => {
    await draft();
    await db.query("SELECT record_eval_score($1, 'brief_writer', 1, 'adversarial', 5, 5)", [ownerToken]);
    await db.query('SELECT publish_agent_version($1, $2, $3)', [ownerToken, 'brief_writer', 1]);
    await draft({ permission_scope: 'brief:read,brief:write' }, 2);
    await db.query("SELECT record_eval_score($1, 'brief_writer', 2, 'adversarial', 5, 5)", [ownerToken]);
    await db.query('SELECT publish_agent_version($1, $2, $3)', [ownerToken, 'brief_writer', 2]);

    const versions = await db.query<{ version: number; status: string }>(
      "SELECT version, status FROM agent_versions WHERE agent_id = 'brief_writer' ORDER BY version",
    );
    expect(versions.rows).toEqual([
      { version: 1, status: 'published' },
      { version: 2, status: 'published' },
    ]);
  });

  it('refuses publishing by anyone but a platform owner', async () => {
    await draft();
    await expect(db.query('SELECT publish_agent_version($1, $2, $3)', [supportToken, 'brief_writer', 1])).rejects.toMatchObject({
      code: '42501',
    });
  });

  it('refuses to publish a version that names a tool the registry does not hold (EP-0507)', async () => {
    await draft({ allowed_tools: ['read_brief', 'send_mail'] });
    await db.query("SELECT record_eval_score($1, 'brief_writer', 1, 'adversarial', 5, 5)", [ownerToken]);
    await expect(db.query('SELECT publish_agent_version($1, $2, $3)', [ownerToken, 'brief_writer', 1])).rejects.toThrow(/send_mail/);
    const status = await db.query<{ status: string }>("SELECT status FROM agent_versions WHERE agent_id = 'brief_writer'");
    expect(status.rows[0]!.status).toBe('draft');
  });
});
