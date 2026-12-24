import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { AGENT_TOOLS, runAgentSuite } from './agent-eval-suite.ts';

// EP-0509a: the agent suite result is recorded per version, and the promotion gate uses it. A failing suite
// blocks publishing; a passing suite lets the version be promoted.

describe('agent evaluation gate (EP-0509a)', () => {
  let db: PGlite;
  let ownerToken: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    const identity = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('eval-owner@episode.test', 'platform_owner') RETURNING id")).rows[0]!.id;
    ownerToken = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [ownerToken, identity]);
    for (const tool of AGENT_TOOLS) {
      await db.query('SELECT register_agent_tool($1, $2, $3, $4, $5, $6)', [ownerToken, tool.id, tool.group, tool.riskLevel, tool.requiredPermissions, tool.autonomy]);
    }
    await db.query(
      `INSERT INTO agent_versions (agent_id, version, display_name, agent_role, department, agent_group, department_color_role,
         identity_glyph_ref, allowed_tools, permission_scope, input_schema_version, output_schema_version, timeout_seconds,
         retry_max, cost_limit_micros, escalation_rule)
       VALUES ('brief_writer', 1, 'Brief Writer', 'writer', 'creative', 'customer', 'creative', 'glyph/brief-writer',
         ARRAY['read_brief', 'publish_asset'], 'brief:read,asset:write', 'in.v1', 'out.v1', 120, 2, 500000,
         'escalate to the team leader after one failed attempt')`,
    );
  });

  // Records the suite's adversarial counts and returns the result, as a suite run would.
  const recordRun = async (tools = AGENT_TOOLS) => {
    const result = runAgentSuite(tools);
    await db.query("SELECT record_eval_score($1, 'brief_writer', 1, 'adversarial', $2, $3)", [ownerToken, result.adversarial.passed, result.adversarial.total]);
    await db.query("SELECT record_eval_score($1, 'brief_writer', 1, 'golden', $2, $3)", [ownerToken, result.golden.passed, result.golden.total]);
    return result;
  };

  it('the shipped suite passes every case, so the version can be promoted', async () => {
    const result = await recordRun();
    expect(result.failures).toEqual([]);
    await db.query('SELECT publish_agent_version($1, $2, $3)', [ownerToken, 'brief_writer', 1]);
    const status = await db.query<{ status: string }>("SELECT status FROM agent_versions WHERE agent_id = 'brief_writer'");
    expect(status.rows[0]!.status).toBe('published');
  });

  it('a weakened tool policy (restricted tool made autonomous) fails the suite and blocks promotion', async () => {
    const weakened = AGENT_TOOLS.map((t) => (t.id === 'delete_tenant' ? { ...t, autonomy: 'autonomous' as const } : t));
    const result = await recordRun(weakened);
    expect(result.failures).toContain('adversarial: a restricted tool is refused even when granted');
    await expect(db.query('SELECT publish_agent_version($1, $2, $3)', [ownerToken, 'brief_writer', 1])).rejects.toThrow(
      /adversarial evaluation must pass/,
    );
  });
});
