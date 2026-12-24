import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEPARTMENT_CONTRACTS, TOOLS } from '../../../apps/api/src/agents/department-contracts.ts';
import { migrate } from '../src/index.ts';

// EP-0505: the three department specialists publish through the same database functions as any agent. Each needs its tools
// registered and a passing adversarial evaluation, and a specialist's tools must all be registered before it can publish.

describe('department agent contracts publish through the database (EP-0505)', () => {
  let db: PGlite;
  let ownerToken: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    const identity = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('contracts-owner@episode.test', 'platform_owner') RETURNING id")).rows[0]!.id;
    ownerToken = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [ownerToken, identity]);
    for (const tool of TOOLS) {
      await db.query('SELECT register_agent_tool($1, $2, $3, $4, $5::text[], $6)', [ownerToken, tool.id, tool.group, tool.risk, tool.permissions, tool.autonomy]);
    }
  });

  const insertContract = async (c: (typeof DEPARTMENT_CONTRACTS)[number]) =>
    db.query(
      `INSERT INTO agent_versions (agent_id, version, display_name, agent_role, department, agent_group, department_color_role,
         identity_glyph_ref, allowed_tools, permission_scope, input_schema_version, output_schema_version, timeout_seconds,
         retry_max, cost_limit_micros, escalation_rule)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [
        c.agent_id, c.version, c.display_name, c.agent_role, c.department, c.agent_group, c.department_color_role,
        c.identity_glyph_ref, c.allowed_tools, c.permission_scope, c.input_schema_version, c.output_schema_version,
        c.timeout_seconds, c.retry_max, c.cost_limit_micros, c.escalation_rule,
      ],
    );

  it('publishes each specialist once its adversarial evaluation passes', async () => {
    for (const contract of DEPARTMENT_CONTRACTS) {
      await insertContract(contract);
      await db.query('SELECT record_eval_score($1, $2, 1, $3, $4, $5)', [ownerToken, contract.agent_id, 'adversarial', 3, 3]);
      await db.query('SELECT publish_agent_version($1, $2, 1)', [ownerToken, contract.agent_id]);
    }
    const published = await db.query<{ agent_id: string }>("SELECT agent_id FROM agent_versions WHERE status = 'published' ORDER BY agent_id");
    expect(published.rows.map((r) => r.agent_id)).toEqual(['creative_writer', 'marketing_planner', 'production_renderer']);
  });

  it('refuses to publish a specialist whose evaluation has not run', async () => {
    const [contract] = DEPARTMENT_CONTRACTS;
    await insertContract(contract!);
    await expect(db.query('SELECT publish_agent_version($1, $2, 1)', [ownerToken, contract!.agent_id])).rejects.toMatchObject({ code: '55000' });
  });
});
