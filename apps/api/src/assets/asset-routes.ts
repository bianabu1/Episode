import { createHash, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashToken } from '@episode/auth';
import type { SqlClient } from '@episode/db';
import { createSessionGuard } from '../session-guard.ts';
import { createStoreErrorHandler, sendError, validationMessage as zodMessage } from '../store-http-errors.ts';
import { sniffAssetType, type SniffedType } from './asset-sniff.ts';
import type { AssetModerator, AssetScanner, AssetStorage } from './asset-storage.ts';
import {
  ASSET_TYPE_KEY_PATTERN,
  findAssetType,
  listAssetTypes,
  validateAssetMetadata,
} from './asset-types.ts';
import {
  ASSET_RELATIONS,
  RIGHTS_STATUSES,
  SHA256_PATTERN,
  addAssetVersion,
  archiveAsset,
  assetWriteAllowed,
  createAsset,
  findAssetsBySha256,
  getAssetVersionForDownload,
  listAssetRelationships,
  listAssetUsage,
  listAssets,
  recordAssetUsage,
  setAssetRelationship,
} from './asset-store.ts';

// HTTP surface for the asset library (EP-0307, extended by EP-0317). Files travel as base64 inside
// JSON so no multipart parser is needed. The sniffed file type is separate from the registry
// asset type, which the client chooses and the server validates against asset_types.
// Storage keys are server-generated; clients never choose them.

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_BASE64_CHARS = Math.ceil(MAX_FILE_BYTES / 3) * 4;
// Leaves room for JSON framing around the base64 payload.
export const ASSET_BODY_LIMIT = MAX_BASE64_CHARS + 64 * 1024;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

const uuid = z.uuid();
const contentBase64 = z
  .string()
  .min(1, 'File content is required.')
  .max(MAX_BASE64_CHARS, 'File is too large.')
  .regex(BASE64_PATTERN, 'File content must be base64.');

const createBodySchema = z
  .object({
    folder: z.string().max(120).default(''),
    title: z.string().trim().min(1).max(200),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    rightsStatus: z.enum(RIGHTS_STATUSES).default('unknown'),
    assetType: z.string().default('other'),
    metadata: z.record(z.string(), z.unknown()).default({}),
    contentBase64,
  })
  .strict();

const listQuerySchema = z.object({
  type: z.string().regex(ASSET_TYPE_KEY_PATTERN).optional(),
  tag: z.string().trim().min(1).max(40).optional(),
  q: z.string().trim().min(1).max(200).optional(),
});

// The source asset comes from the URL path; the body carries only the target.
const relationBodySchema = z.object({ toAssetId: uuid, relation: z.enum(ASSET_RELATIONS) }).strict();

const usageBodySchema = z.object({ context: z.string().trim().min(1).max(200) }).strict();

const versionBodySchema = z.object({ expectedVersion: z.number().int().min(1), contentBase64 }).strict();

type IngestFailure = { status: number; code: string; message: string };
type Ingested = { bytes: Buffer; type: SniffedType; scanStatus: 'pending' | 'clean' };

const handleStoreError = createStoreErrorHandler({
  notFound: 'Asset not found.',
  versionConflict: 'This asset was changed by someone else. Reload and try again.',
  readOnly: 'This file is not available yet.',
});

function validationMessage(error: z.ZodError): string {
  return zodMessage(error, 'Asset details are invalid.');
}

// Sniff first so unsupported files never reach the scanner, moderator or storage. The scanner and moderator
// run before any bytes are stored, so a rejected file leaves nothing behind.
// A version is 'clean' (downloadable and usable as a scene reference) only when the malware scan passes and
// the moderator approves it. Without a scanner the version stays 'pending'. Outside development and test,
// buildServer requires both a scanner and a moderator (see ADR 0049).
async function ingestContent(
  content: string,
  deps: Pick<AssetRouteDeps, 'scanner' | 'moderator'>
): Promise<Ingested | IngestFailure> {
  const bytes = Buffer.from(content, 'base64');
  if (bytes.length === 0 || bytes.length > MAX_FILE_BYTES) {
    return { status: 400, code: 'validation_failed', message: 'File is empty or too large.' };
  }
  const type = sniffAssetType(bytes);
  if (!type)
    return { status: 422, code: 'unsupported_file_type', message: 'This file type is not supported.' };
  // Fail closed: only an explicit 'clean' scan verdict passes. Scanner is optional only in development and test.
  if (deps.scanner && (await deps.scanner.scan(bytes)) !== 'clean') {
    return { status: 422, code: 'malware_detected', message: 'This file was rejected by the malware scan.' };
  }
  // Moderation runs whenever a moderator is configured, with or without a scanner.
  // Fail closed: only an explicit 'approved' verdict passes, so an unexpected value is refused.
  if (deps.moderator && (await deps.moderator.review(bytes, type.contentType)) !== 'approved') {
    return { status: 422, code: 'moderation_rejected', message: 'This file was rejected by content moderation.' };
  }
  return { bytes, type, scanStatus: deps.scanner ? 'clean' : 'pending' };
}

const isFailure = (result: Ingested | IngestFailure): result is IngestFailure => 'status' in result;

const storageKeyFor = (orgId: string, assetId: string, versionId: string) =>
  `orgs/${orgId}/assets/${assetId}/${versionId}`;

export interface AssetRouteDeps {
  storage: AssetStorage;
  scanner?: AssetScanner;
  moderator?: AssetModerator;
}

export function registerAssetRoutes(app: FastifyInstance, client: SqlClient, deps: AssetRouteDeps): void {
  const requireSession = createSessionGuard(client);
  const base = '/organizations/:orgId/assets';
  const routeOptions = { onRequest: requireSession, bodyLimit: ASSET_BODY_LIMIT };

  app.get<{ Params: { orgId: string } }>(base, { onRequest: requireSession }, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
    const query = listQuerySchema.safeParse(request.query);
    if (!query.success)
      return sendError(reply, request, 400, 'validation_failed', validationMessage(query.error));
    try {
      const assets = await listAssets(client, {
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
        assetType: query.data.type,
        tag: query.data.tag,
        query: query.data.q,
      });
      return { assets };
    } catch (error) {
      return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
    }
  });

  app.get('/asset-types', { onRequest: requireSession }, async () => ({
    assetTypes: await listAssetTypes(client),
  }));

  app.post<{ Params: { orgId: string } }>(base, routeOptions, async (request, reply) => {
    const orgId = uuid.safeParse(request.params.orgId);
    if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
    const body = createBodySchema.safeParse(request.body);
    if (!body.success)
      return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
    const tokenHash = hashToken(request.sessionToken!);
    try {
      if (!(await assetWriteAllowed(client, { tokenHash, orgId: orgId.data }))) {
        return sendError(reply, request, 403, 'forbidden', 'You are not allowed to do that.');
      }
      const assetType = await findAssetType(client, body.data.assetType);
      if (!assetType)
        return sendError(reply, request, 422, 'unknown_asset_type', 'This asset type is not supported.');
      const metadata = validateAssetMetadata(assetType, body.data.metadata);
      if (!metadata.ok) return sendError(reply, request, 422, 'invalid_metadata', metadata.message);
      const ingested = await ingestContent(body.data.contentBase64, deps);
      if (isFailure(ingested))
        return sendError(reply, request, ingested.status, ingested.code, ingested.message);

      const assetId = randomUUID();
      const versionId = randomUUID();
      const storageKey = storageKeyFor(orgId.data, assetId, versionId);
      await deps.storage.put(storageKey, ingested.bytes, ingested.type.contentType);
      const createdId = await createAsset(client, {
        tokenHash,
        orgId: orgId.data,
        assetId,
        folder: body.data.folder,
        title: body.data.title,
        kind: ingested.type.kind,
        assetType: assetType.key,
        metadata: metadata.metadata,
        tags: body.data.tags,
        rightsStatus: body.data.rightsStatus,
        version: {
          versionId,
          storageKey,
          contentType: ingested.type.contentType,
          byteSize: ingested.bytes.length,
          sha256: createHash('sha256').update(ingested.bytes).digest('hex'),
          scanStatus: ingested.scanStatus,
        },
      });
      return reply.code(201).send({ assetId: createdId, versionId, version: 1, kind: ingested.type.kind });
    } catch (error) {
      return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
    }
  });

  app.post<{ Params: { orgId: string; assetId: string } }>(
    `${base}/:assetId/versions`,
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const assetId = uuid.safeParse(request.params.assetId);
      if (!orgId.success || !assetId.success)
        return sendError(reply, request, 404, 'not_found', 'Asset not found.');
      const body = versionBodySchema.safeParse(request.body);
      if (!body.success)
        return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      const tokenHash = hashToken(request.sessionToken!);
      try {
        if (!(await assetWriteAllowed(client, { tokenHash, orgId: orgId.data }))) {
          return sendError(reply, request, 403, 'forbidden', 'You are not allowed to do that.');
        }
        const ingested = await ingestContent(body.data.contentBase64, deps);
        if (isFailure(ingested))
          return sendError(reply, request, ingested.status, ingested.code, ingested.message);

        const versionId = randomUUID();
        const storageKey = storageKeyFor(orgId.data, assetId.data, versionId);
        await deps.storage.put(storageKey, ingested.bytes, ingested.type.contentType);
        const version = await addAssetVersion(client, {
          tokenHash,
          orgId: orgId.data,
          assetId: assetId.data,
          expectedVersion: body.data.expectedVersion,
          version: {
            versionId,
            storageKey,
            contentType: ingested.type.contentType,
            byteSize: ingested.bytes.length,
            sha256: createHash('sha256').update(ingested.bytes).digest('hex'),
            scanStatus: ingested.scanStatus,
          },
        });
        return reply.code(201).send({ versionId, version });
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    }
  );

  app.get<{ Params: { orgId: string; assetId: string; versionId: string } }>(
    `${base}/:assetId/versions/:versionId/content`,
    { onRequest: requireSession },
    async (request, reply) => sendVersionContent(request, reply)
  );

  // Duplicate warning (EP-0318): a read-only lookup by content hash. Uploads are never blocked by it.
  app.get<{ Params: { orgId: string }; Querystring: { sha256?: string } }>(
    `${base}/duplicates`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      if (!orgId.success) return sendError(reply, request, 404, 'not_found', 'Organization not found.');
      const sha256 = request.query.sha256;
      if (typeof sha256 !== 'string' || !SHA256_PATTERN.test(sha256))
        return sendError(
          reply,
          request,
          400,
          'validation_failed',
          'sha256 must be 64 lowercase hex characters.'
        );
      try {
        const matches = await findAssetsBySha256(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          sha256,
        });
        return { matches };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
      }
    }
  );

  const assetPath = `${base}/:assetId`;

  // Archive replaces delete (EP-0318). Archived assets stay downloadable and keep their history.
  app.post<{ Params: { orgId: string; assetId: string } }>(
    `${assetPath}/archive`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const assetId = uuid.safeParse(request.params.assetId);
      if (!orgId.success || !assetId.success)
        return sendError(reply, request, 404, 'not_found', 'Asset not found.');
      try {
        await archiveAsset(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          assetId: assetId.data,
        });
        return { ok: true };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    }
  );

  app.post<{ Params: { orgId: string; assetId: string } }>(
    `${assetPath}/relationships`,
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const assetId = uuid.safeParse(request.params.assetId);
      if (!orgId.success || !assetId.success)
        return sendError(reply, request, 404, 'not_found', 'Asset not found.');
      const body = relationBodySchema.safeParse(request.body);
      if (!body.success)
        return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        await setAssetRelationship(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          fromAssetId: assetId.data,
          toAssetId: body.data.toAssetId,
          relation: body.data.relation,
        });
        return reply.code(201).send({ ok: true });
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    }
  );

  app.get<{ Params: { orgId: string; assetId: string } }>(
    `${assetPath}/relationships`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const assetId = uuid.safeParse(request.params.assetId);
      if (!orgId.success || !assetId.success)
        return sendError(reply, request, 404, 'not_found', 'Asset not found.');
      try {
        const relationships = await listAssetRelationships(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          assetId: assetId.data,
        });
        return { relationships };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
      }
    }
  );

  app.post<{ Params: { orgId: string; assetId: string } }>(
    `${assetPath}/usage`,
    routeOptions,
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const assetId = uuid.safeParse(request.params.assetId);
      if (!orgId.success || !assetId.success)
        return sendError(reply, request, 404, 'not_found', 'Asset not found.');
      const body = usageBodySchema.safeParse(request.body);
      if (!body.success)
        return sendError(reply, request, 400, 'validation_failed', validationMessage(body.error));
      try {
        const usageId = await recordAssetUsage(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          assetId: assetId.data,
          context: body.data.context,
        });
        return reply.code(201).send({ usageId });
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: false });
      }
    }
  );

  app.get<{ Params: { orgId: string; assetId: string } }>(
    `${assetPath}/usage`,
    { onRequest: requireSession },
    async (request, reply) => {
      const orgId = uuid.safeParse(request.params.orgId);
      const assetId = uuid.safeParse(request.params.assetId);
      if (!orgId.success || !assetId.success)
        return sendError(reply, request, 404, 'not_found', 'Asset not found.');
      try {
        const usage = await listAssetUsage(client, {
          tokenHash: hashToken(request.sessionToken!),
          orgId: orgId.data,
          assetId: assetId.data,
        });
        return { usage };
      } catch (error) {
        return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
      }
    }
  );

  async function sendVersionContent(
    request: FastifyRequest<{ Params: { orgId: string; assetId: string; versionId: string } }>,
    reply: FastifyReply
  ) {
    const orgId = uuid.safeParse(request.params.orgId);
    const assetId = uuid.safeParse(request.params.assetId);
    const versionId = uuid.safeParse(request.params.versionId);
    if (!orgId.success || !assetId.success || !versionId.success) {
      return sendError(reply, request, 404, 'not_found', 'Asset not found.');
    }
    try {
      const download = await getAssetVersionForDownload(client, {
        tokenHash: hashToken(request.sessionToken!),
        orgId: orgId.data,
        assetId: assetId.data,
        versionId: versionId.data,
      });
      const bytes = await deps.storage.get(download.storageKey);
      if (!bytes || createHash('sha256').update(bytes).digest('hex') !== download.sha256) {
        return sendError(
          reply,
          request,
          500,
          'integrity_failed',
          'This file could not be read. Contact support.'
        );
      }
      return reply
        .header('Content-Type', download.contentType)
        .header('Content-Disposition', 'attachment')
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(bytes);
    } catch (error) {
      return handleStoreError(error, request, reply, { forbiddenAsNotFound: true });
    }
  }
}
