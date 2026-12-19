import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { loadConfig } from '@episode/config';
import { migrate, withTenantContext } from '@episode/db';
import { hashToken } from '@episode/auth';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryAssetStorage, type AssetScanner } from '../src/assets/asset-storage.ts';
import { createMemoryEmailSender } from '../src/notifications/email-sender.ts';
import {
  claimEmailDeliveries,
  dispatchEmailDeliveries,
  MAX_DELIVERY_ATTEMPTS,
} from '../src/notifications/notification-store.ts';
import { buildServer } from '../src/server.ts';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);
const clean: AssetScanner = { scan: async () => 'clean' };
const CREATOR_EMAIL = 'creative@example.com';

describe('notification preferences and email delivery', () => {
  let db: PGlite;
  let app: FastifyInstance;
  let orgId: string;
  let creatorCookie: string;
  let approverCookie: string;
  let outsiderCookie: string;
  let assetId: string;
  let versionId: string;

  const insertUser = async (email: string): Promise<string> =>
    (await db.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [email, 'x'])).rows[0]!.id;

  const cookieFor = async (userId: string): Promise<string> => {
    const raw = randomBytes(32).toString('hex');
    await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [
      hashToken(raw),
      userId,
    ]);
    return `episode_session=${raw}`;
  };

  const prefsUrl = () => `/organizations/${orgId}/notification-preferences`;
  const deliveriesUrl = () => `/organizations/${orgId}/notification-deliveries`;

  const enableEmail = (cookie: string, kind: string) =>
    app.inject({ method: 'PUT', url: prefsUrl(), headers: { cookie }, payload: { kind, emailEnabled: true } });

  // Each revision request creates an in-app notification for the uploader (the creator).
  const requestRevision = (cookie: string) =>
    app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/assets/${assetId}/versions/${versionId}/decisions`,
      headers: { cookie },
      payload: { decision: 'revision_requested' },
    });

  const listDeliveries = async (cookie: string) => {
    const res = await app.inject({ method: 'GET', url: deliveriesUrl(), headers: { cookie } });
    expect(res.statusCode).toBe(200);
    return res.json<{ deliveries: { status: string; attempts: number; lastError: string | null }[] }>().deliveries;
  };

  beforeEach(async () => {
    db = new PGlite();
    await migrate(db);
    orgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-a', 'A') RETURNING id")).rows[0]!.id;
    const otherOrgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-b', 'B') RETURNING id")).rows[0]!.id;
    const creatorId = await insertUser(CREATOR_EMAIL);
    const approverId = await insertUser('approver@example.com');
    const outsiderId = await insertUser('outsider@example.com');
    await db.query(
      "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'creative_manager'), ($1, $3, 'marketing_manager')",
      [orgId, creatorId, approverId],
    );
    await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'organization_owner')", [otherOrgId, outsiderId]);
    creatorCookie = await cookieFor(creatorId);
    approverCookie = await cookieFor(approverId);
    outsiderCookie = await cookieFor(outsiderId);

    app = buildServer({
      config: loadConfig({ NODE_ENV: 'test' }),
      db,
      assetStorage: createMemoryAssetStorage(),
      assetScanner: clean,
    });
    const upload = await app.inject({
      method: 'POST',
      url: `/organizations/${orgId}/assets`,
      headers: { cookie: creatorCookie },
      payload: { title: 'Hero', contentBase64: PNG.toString('base64') },
    });
    expect(upload.statusCode).toBe(201);
    const body = upload.json<{ assetId: string; versionId: string }>();
    assetId = body.assetId;
    versionId = body.versionId;
  });

  afterEach(async () => {
    await app.close();
    await db.close();
  });

  it('defaults every kind to email off and lists both kinds', async () => {
    const res = await app.inject({ method: 'GET', url: prefsUrl(), headers: { cookie: creatorCookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json<{ preferences: { kind: string; emailEnabled: boolean }[] }>().preferences).toEqual(
      expect.arrayContaining([
        { kind: 'review_decision', emailEnabled: false },
        { kind: 'review_comment', emailEnabled: false },
      ]),
    );
  });

  it('queues no email while the recipient has not opted in', async () => {
    expect((await requestRevision(approverCookie)).statusCode).toBe(201);
    expect(await listDeliveries(creatorCookie)).toEqual([]);
  });

  it('queues and sends email only after the recipient opts in', async () => {
    expect((await enableEmail(creatorCookie, 'review_decision')).statusCode).toBe(204);
    expect((await requestRevision(approverCookie)).statusCode).toBe(201);

    const queued = await listDeliveries(creatorCookie);
    expect(queued).toHaveLength(1);
    expect(queued[0]!.status).toBe('queued');

    const sender = createMemoryEmailSender();
    const result = await dispatchEmailDeliveries(db, { orgId, sender, limit: 10 });
    expect(result).toEqual({ claimed: 1, sent: 1, failed: 0 });
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]!.to).toBe(CREATOR_EMAIL);
    expect(sender.sent[0]!.text).not.toContain('Hero');

    const after = await listDeliveries(creatorCookie);
    expect(after[0]!.status).toBe('sent');
  });

  it('keeps a failed send visible and stops retrying after the attempt cap', async () => {
    await enableEmail(creatorCookie, 'review_decision');
    await requestRevision(approverCookie);
    const sender = createMemoryEmailSender({ failFor: [CREATOR_EMAIL] });

    await dispatchEmailDeliveries(db, { orgId, sender, limit: 10 });
    const afterFirst = await listDeliveries(creatorCookie);
    expect(afterFirst[0]).toMatchObject({ status: 'queued', attempts: 1 });
    expect(afterFirst[0]!.lastError).toBe('Email could not be delivered.');

    for (let i = 1; i < MAX_DELIVERY_ATTEMPTS; i += 1) {
      await dispatchEmailDeliveries(db, { orgId, sender, limit: 10 });
    }
    const exhausted = await listDeliveries(creatorCookie);
    expect(exhausted[0]).toMatchObject({ status: 'failed', attempts: MAX_DELIVERY_ATTEMPTS });

    const extra = await dispatchEmailDeliveries(db, { orgId, sender, limit: 10 });
    expect(extra.claimed).toBe(0);
  });

  it('hides deliveries and preferences from users outside the organization', async () => {
    await enableEmail(creatorCookie, 'review_decision');
    await requestRevision(approverCookie);

    const deliveries = await app.inject({ method: 'GET', url: deliveriesUrl(), headers: { cookie: outsiderCookie } });
    expect(deliveries.statusCode).toBe(404);
    const prefs = await app.inject({
      method: 'PUT',
      url: prefsUrl(),
      headers: { cookie: outsiderCookie },
      payload: { kind: 'review_decision', emailEnabled: true },
    });
    expect(prefs.statusCode).toBe(404);
  });

  it('shows each member only their own deliveries', async () => {
    await enableEmail(creatorCookie, 'review_decision');
    await requestRevision(approverCookie);
    expect(await listDeliveries(approverCookie)).toEqual([]);
    expect(await listDeliveries(creatorCookie)).toHaveLength(1);
  });

  it('refuses worker calls that name an org other than the session org', async () => {
    await enableEmail(creatorCookie, 'review_decision');
    await requestRevision(approverCookie);
    const otherOrgId = (await db.query<{ id: string }>("INSERT INTO organizations (slug, name) VALUES ('agency-c', 'C') RETURNING id")).rows[0]!.id;

    await expect(
      withTenantContext(db, { orgId }, (tx) => claimEmailDeliveries(tx, { orgId: otherOrgId, limit: 10 })),
    ).rejects.toThrow('worker org does not match session org');

    const own = await withTenantContext(db, { orgId }, (tx) => claimEmailDeliveries(tx, { orgId, limit: 10 }));
    expect(own).toHaveLength(1);
  });

  it('rejects an unknown notification kind', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: prefsUrl(),
      headers: { cookie: creatorCookie },
      payload: { kind: 'payroll_alert', emailEnabled: true },
    });
    expect(res.statusCode).toBe(400);
  });
});
