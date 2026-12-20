import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryAssetStorage } from '../src/assets/asset-storage.ts';
import { buildServer } from '../src/server.ts';

describe('direct brand workspace (EP-0313)', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let agencyId: string;
  let brandId: string;
  let creatorRaw: string;
  let outsiderRaw: string;
  let creatorId: string;
  let brandAssetVersionId: string;
  let brandAssetId: string;
  let agencyAssetId: string;
  let agencyAssetVersionId: string;

  const insertUser = async (email: string): Promise<string> =>
    (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  const sessionFor = async (userId: string): Promise<string> => {
    const raw = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [
      hashToken(raw),
      userId,
    ]);
    return raw;
  };

  const insertAsset = async (org: string, uploader: string): Promise<{ assetId: string; versionId: string }> => {
    const assetId = (
      await db.query<{ id: string }>(
        "INSERT INTO assets (org_id, title, kind, created_by) VALUES ($1, 'Hero', 'image', $2) RETURNING id",
        [org, uploader],
      )
    ).rows[0]!.id;
    const versionId = (
      await db.query<{ id: string }>(
        `INSERT INTO asset_versions (asset_id, org_id, version, storage_key, content_type, byte_size, sha256, scan_status, uploaded_by)
         VALUES ($1, $2, 1, $3, 'image/png', 10, $4, 'clean', $5) RETURNING id`,
        [assetId, org, `key-${randomBytes(8).toString('hex')}`, 'a'.repeat(64), uploader],
      )
    ).rows[0]!.id;
    return { assetId, versionId };
  };

  const approve = (raw: string, org: string, asset: string, version: string) =>
    db.query('SELECT record_asset_review($1, $2, $3, $4, $5, $6)', [hashToken(raw), org, asset, version, 'approved', '']);

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    agencyId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency', 'Agency') RETURNING id")).rows[0]!.id;
    brandId = (
      await db.query<{ id: string }>(
        "INSERT INTO organizations (slug, name, workspace_kind, self_approval_allowed) VALUES ('brand', 'Brand', 'direct_brand', true) RETURNING id",
      )
    ).rows[0]!.id;
    creatorId = await insertUser('creator@example.com');
    const outsiderId = await insertUser('outsider@example.com');
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'creative_manager'), ($3, $2, 'creative_manager')",
      [agencyId, creatorId, brandId],
    );
    creatorRaw = await sessionFor(creatorId);
    outsiderRaw = await sessionFor(outsiderId);
    const brandAsset = await insertAsset(brandId, creatorId);
    brandAssetId = brandAsset.assetId;
    brandAssetVersionId = brandAsset.versionId;
    const agencyAsset = await insertAsset(agencyId, creatorId);
    agencyAssetId = agencyAsset.assetId;
    agencyAssetVersionId = agencyAsset.versionId;
    app = buildServer({ config: loadConfig({ NODE_ENV: 'test' }), db, assetStorage: createMemoryAssetStorage() });
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('lets the uploader approve their own asset in a direct brand, but not in an agency', async () => {
    await approve(creatorRaw, brandId, brandAssetId, brandAssetVersionId);
    const decided = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM asset_version_reviews WHERE org_id = $1', [brandId]);
    expect(decided.rows[0]!.n).toBe(1);

    await expect(approve(creatorRaw, agencyId, agencyAssetId, agencyAssetVersionId)).rejects.toMatchObject({ code: '42501' });
  });

  it('returns the workspace kind to a member and 404 to an outsider', async () => {
    const member = await app.inject({
      method: 'GET',
      url: `/organizations/${brandId}/workspace`,
      headers: { cookie: `episode_session=${creatorRaw}` },
    });
    expect(member.statusCode).toBe(200);
    expect(member.json()).toEqual({ workspace: { kind: 'direct_brand', selfApprovalAllowed: true } });

    const outsider = await app.inject({
      method: 'GET',
      url: `/organizations/${brandId}/workspace`,
      headers: { cookie: `episode_session=${outsiderRaw}` },
    });
    expect(outsider.statusCode).toBe(404);
  });

  it('hides the agency accounts list from a direct brand but serves it to an agency', async () => {
    const brand = await app.inject({
      method: 'GET',
      url: `/organizations/${brandId}/accounts`,
      headers: { cookie: `episode_session=${creatorRaw}` },
    });
    expect(brand.statusCode).toBe(404);

    const agency = await app.inject({
      method: 'GET',
      url: `/organizations/${agencyId}/accounts`,
      headers: { cookie: `episode_session=${creatorRaw}` },
    });
    expect(agency.statusCode).toBe(200);
  });

  it('rejects an unknown workspace kind when creating an organization', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/organizations',
      headers: { cookie: `episode_session=${creatorRaw}` },
      payload: { slug: 'new-brand', name: 'New', workspaceKind: 'enterprise' },
    });
    expect(response.statusCode).toBe(400);
  });
});
