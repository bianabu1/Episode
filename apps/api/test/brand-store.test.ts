import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '@episode/db';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseBrandProfile } from '../src/brand/brand-brain.ts';
import { loadLatestBrandProfile, saveBrandProfile } from '../src/brand/brand-store.ts';
import { stylePackContentHash } from '../src/brand/brand-style-pack.ts';

const VERIFIER = '11111111-1111-4111-8111-111111111111';
const verifiedFact = <T>(value: T) => ({
  status: 'verified' as const,
  value,
  provenance: { source: 'user' as const, capturedAt: '2025-01-01T00:00:00.000Z' },
  verifiedBy: VERIFIER,
  verifiedAt: '2025-01-02T00:00:00.000Z',
});
const profile = (positioning: string) => ({
  positioning: verifiedFact(positioning),
  audience: verifiedFact('Small retailers'),
  voice: verifiedFact('Plain and direct'),
  visualIdentity: verifiedFact('Navy and cream'),
  products: verifiedFact(['Starter plan']),
});

describe('brand profile storage and access', () => {
  let db: PGlite;
  let orgA: string;
  let orgB: string;
  let owner: string;
  let viewer: string;
  let outsider: string;
  let ownerToken: string;
  let viewerToken: string;
  let outsiderToken: string;

  const tokenFor = async (userId: string): Promise<string> => {
    const hash = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [hash, userId]);
    return hash;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgA = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('org-a', 'A') RETURNING id")).rows[0]!.id;
    orgB = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('org-b', 'B') RETURNING id")).rows[0]!.id;
    owner = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('owner@example.com', 'x') RETURNING id")).rows[0]!.id;
    viewer = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('viewer@example.com', 'x') RETURNING id")).rows[0]!.id;
    outsider = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('outsider@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner'), ($1, $3, 'client_viewer')",
      [orgA, owner, viewer],
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [orgB, outsider]);
    ownerToken = await tokenFor(owner);
    viewerToken = await tokenFor(viewer);
    outsiderToken = await tokenFor(outsider);
  });

  afterEach(async () => {
    await db.close();
  });

  it('keeps the style pack hash identical after a database round trip', async () => {
    const stylePack = {
      palette: verifiedFact([{ role: 'primary', name: 'Navy', hex: '#1A2B3C' }]),
      typography: verifiedFact({ heading: 'Serif', body: 'Sans' }),
      logoRules: verifiedFact({ clearSpaceRatio: 0.25, minWidthPx: 120, misuse: [] }),
    };
    await saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: stylePack });
    const saved = await loadLatestBrandProfile(db, { tokenHash: ownerToken, orgId: orgA });
    expect(saved).not.toBeNull();
    expect(stylePackContentHash(saved!.body)).toBe(stylePackContentHash(parseBrandProfile(stylePack)));
  });

  it('lets an editor save versions 1 then 2 and reads back the latest', async () => {
    expect(await saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: profile('First') })).toBe(1);
    expect(await saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: profile('Second'), changeNote: 'Update' })).toBe(2);

    const latest = await loadLatestBrandProfile(db, { tokenHash: ownerToken, orgId: orgA });
    expect(latest?.version).toBe(2);
    expect(latest?.body.positioning?.value).toBe('Second');
  });

  it('returns null when no profile has been saved', async () => {
    expect(await loadLatestBrandProfile(db, { tokenHash: ownerToken, orgId: orgA })).toBeNull();
  });

  it('refuses a save from a client viewer', async () => {
    await expect(saveBrandProfile(db, { tokenHash: viewerToken, orgId: orgA, body: profile('Nope') })).rejects.toThrow(/not authorized/);
  });

  it('refuses reads from a client viewer', async () => {
    await saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: profile('Internal') });
    await expect(loadLatestBrandProfile(db, { tokenHash: viewerToken, orgId: orgA })).rejects.toThrow(/not authorized/);
  });

  it('does not expose one organization profile to another organization', async () => {
    await saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: profile('Only A') });
    await expect(loadLatestBrandProfile(db, { tokenHash: outsiderToken, orgId: orgA })).rejects.toThrow(/not authorized/);
    expect(await loadLatestBrandProfile(db, { tokenHash: outsiderToken, orgId: orgB })).toBeNull();
  });

  it('rejects an invalid body before it reaches the database', async () => {
    await expect(
      saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: { positioning: 'bare string' } }),
    ).rejects.toThrow();
    const rows = await db.query('SELECT count(*)::int AS n FROM brand_profile_versions');
    expect(rows.rows[0]).toEqual({ n: 0 });
  });

  it('fails a stale write instead of overwriting an existing version', async () => {
    await saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: profile('One') });
    await expect(
      db.query(
        "INSERT INTO brand_profile_versions (org_id, version, body, edited_by) VALUES ($1, 1, '{}'::jsonb, $2)",
        [orgA, owner],
      ),
    ).rejects.toThrow(/unique/i);
  });

  it('attributes verified facts to the saving editor rather than the client-supplied verifier', async () => {
    await saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: profile('Forged') });
    const latest = await loadLatestBrandProfile(db, { tokenHash: ownerToken, orgId: orgA });
    expect(latest?.body.positioning?.status).toBe('verified');
    if (latest?.body.positioning?.status === 'verified') {
      expect(latest.body.positioning.verifiedBy).toBe(owner);
      expect(latest.body.positioning.verifiedAt).not.toBe('2025-01-02T00:00:00.000Z');
    }
  });

  it('refuses a save or read once the session is revoked', async () => {
    await db.query('UPDATE sessions SET revoked_at = now() WHERE token_hash = $1', [ownerToken]);
    await expect(saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: profile('Late') })).rejects.toThrow(/not authorized/);
    await expect(loadLatestBrandProfile(db, { tokenHash: ownerToken, orgId: orgA })).rejects.toThrow(/not authorized/);
  });

  it('refuses a save from a team member who is not a brand editor', async () => {
    const member = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('member@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'team_member')", [orgA, member]);
    const memberToken = await tokenFor(member);
    await expect(saveBrandProfile(db, { tokenHash: memberToken, orgId: orgA, body: profile('Nope') })).rejects.toThrow(/not authorized/);
  });

  it('keeps the original verifier when a verified fact is unchanged, and re-attributes it when changed', async () => {
    const admin = (await db.query<{ id: string }>("INSERT INTO users (email, password_hash) VALUES ('admin@example.com', 'x') RETURNING id")).rows[0]!.id;
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_admin')", [orgA, admin]);
    const adminToken = await tokenFor(admin);

    await saveBrandProfile(db, { tokenHash: ownerToken, orgId: orgA, body: profile('Stable') });
    const first = await loadLatestBrandProfile(db, { tokenHash: ownerToken, orgId: orgA });
    const firstFact = first?.body.positioning;
    expect(firstFact?.status === 'verified' && firstFact.verifiedBy).toBe(owner);

    await saveBrandProfile(db, { tokenHash: adminToken, orgId: orgA, body: profile('Stable') });
    const unchanged = (await loadLatestBrandProfile(db, { tokenHash: adminToken, orgId: orgA }))?.body.positioning;
    expect(unchanged).toEqual(firstFact);

    const reSourced = { ...profile('Stable'), positioning: { ...verifiedFact('Stable'), provenance: { source: 'user' as const, sourceRef: 'doc-2', capturedAt: '2025-01-03T00:00:00.000Z' } } };
    await saveBrandProfile(db, { tokenHash: adminToken, orgId: orgA, body: reSourced });
    const reSourcedFact = (await loadLatestBrandProfile(db, { tokenHash: adminToken, orgId: orgA }))?.body.positioning;
    expect(reSourcedFact?.status === 'verified' && reSourcedFact.verifiedBy).toBe(admin);

    await saveBrandProfile(db, { tokenHash: adminToken, orgId: orgA, body: profile('Changed') });
    const changed = (await loadLatestBrandProfile(db, { tokenHash: adminToken, orgId: orgA }))?.body.positioning;
    expect(changed?.status === 'verified' && changed.verifiedBy).toBe(admin);
  });

  it('does not grant the brand functions to PUBLIC', async () => {
    const result = await db.query<{ granted: boolean }>(
      "SELECT has_function_privilege('public', 'brand_profile_save(text, uuid, jsonb, text)', 'EXECUTE') AS granted",
    );
    expect(result.rows[0]?.granted).toBe(false);
  });
});
