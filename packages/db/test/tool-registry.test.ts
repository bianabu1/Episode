import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/index.ts';

// EP-0507: tools are registered once by a platform owner, and a registered tool cannot be changed.

describe('persisted tool registry (EP-0507)', () => {
  let db: PGlite;
  let ownerToken: string;

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    const identity = (await db.query<{ id: string }>("INSERT INTO platform_identities (email, role) VALUES ('tools-owner@episode.test', 'platform_owner') RETURNING id")).rows[0]!.id;
    ownerToken = randomBytes(32).toString('hex');
    await db.query("INSERT INTO platform_sessions (token_hash, identity_id, expires_at, reauthenticated_at) VALUES ($1, $2, now() + interval '4 hours', now())", [ownerToken, identity]);
  });

  it('lets a platform owner register a tool, and refuses a caller without a platform session', async () => {
    await db.query("SELECT register_agent_tool($1, 'read_brief', 'customer', 'low', ARRAY['brief:read'], 'autonomous')", [ownerToken]);
    await expect(
      db.query("SELECT register_agent_tool($1, 'send_mail', 'customer', 'high', ARRAY['mail:send'], 'approval_required')", [randomBytes(32).toString('hex')]),
    ).rejects.toMatchObject({ code: '42501' });

    const stored = await db.query<{ id: string; required_permissions: string[] }>('SELECT id, required_permissions FROM agent_tools');
    expect(stored.rows).toEqual([{ id: 'read_brief', required_permissions: ['brief:read'] }]);
  });

  it('refuses a second registration of the same tool, so a definition cannot be replaced', async () => {
    await db.query("SELECT register_agent_tool($1, 'read_brief', 'customer', 'low', ARRAY['brief:read'], 'autonomous')", [ownerToken]);
    await expect(
      db.query("SELECT register_agent_tool($1, 'read_brief', 'customer', 'low', ARRAY[]::text[], 'autonomous')", [ownerToken]),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('rejects an unknown autonomy level or a malformed tool id', async () => {
    await expect(
      db.query("SELECT register_agent_tool($1, 'read_brief', 'customer', 'low', ARRAY[]::text[], 'always_yes')", [ownerToken]),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      db.query("SELECT register_agent_tool($1, 'Read-Brief', 'customer', 'low', ARRAY[]::text[], 'autonomous')", [ownerToken]),
    ).rejects.toMatchObject({ code: '23514' });
  });
});
