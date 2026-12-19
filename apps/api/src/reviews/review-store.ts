import type { SqlClient } from '@episode/db';
import { z } from 'zod';

// Review store (EP-0308). Authorization, version binding, four-eyes approval, and the
// clean-scan gate live in the SQL functions in migration 0011. This layer validates input
// and maps rows to API shapes.

const idSchema = z.uuid();
const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

export const REVIEW_DECISIONS = ['approved', 'revision_requested'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export interface VersionReview {
  versionNumber: number;
  scanState: string;
  uploaderId: string;
  latestDecision: string | null;
  latestDecidedBy: string | null;
  latestDecidedAt: string | null;
  commentTotal: number;
}

export interface ReviewHistoryEntry {
  kind: 'decision' | 'comment';
  id: string;
  actorId: string;
  decision: string | null;
  body: string;
  createdAt: string;
}

export interface NotificationItem {
  notificationId: string;
  kind: string;
  assetId: string;
  assetVersionId: string;
  createdAt: string;
  readAt: string | null;
}

type ReviewRow = {
  version_number: number;
  scan_state: string;
  uploader_id: string;
  latest_decision: string | null;
  latest_decided_by: string | null;
  latest_decided_at: Date | string | null;
  comment_total: string | number;
};

type HistoryRow = {
  entry_kind: 'decision' | 'comment';
  entry_id: string;
  actor_id: string;
  decision: string | null;
  body: string;
  created_at: Date | string;
};

type NotificationRow = {
  notification_id: string;
  kind: string;
  asset_id: string;
  asset_version_id: string;
  created_at: Date | string;
  read_at: Date | string | null;
};

const toIso = (value: Date | string): string => new Date(value).toISOString();
const toIsoOrNull = (value: Date | string | null): string | null => (value === null ? null : toIso(value));

const versionSchema = z.object({ ...authContext, assetId: idSchema, versionId: idSchema });

export interface VersionInput {
  tokenHash: string;
  orgId: string;
  assetId: string;
  versionId: string;
}

export async function getVersionReview(db: SqlClient, input: VersionInput): Promise<VersionReview> {
  const parsed = versionSchema.parse(input);
  const { rows } = await db.query<ReviewRow>(
    'SELECT * FROM get_asset_version_review($1, $2, $3, $4)',
    [parsed.tokenHash, parsed.orgId, parsed.assetId, parsed.versionId],
  );
  const row = rows[0]!;
  return {
    versionNumber: row.version_number,
    scanState: row.scan_state,
    uploaderId: row.uploader_id,
    latestDecision: row.latest_decision,
    latestDecidedBy: row.latest_decided_by,
    latestDecidedAt: toIsoOrNull(row.latest_decided_at),
    commentTotal: Number(row.comment_total),
  };
}

export async function listReviewHistory(db: SqlClient, input: VersionInput): Promise<ReviewHistoryEntry[]> {
  const parsed = versionSchema.parse(input);
  const { rows } = await db.query<HistoryRow>(
    'SELECT * FROM list_asset_review_history($1, $2, $3, $4)',
    [parsed.tokenHash, parsed.orgId, parsed.assetId, parsed.versionId],
  );
  return rows.map((row) => ({
    kind: row.entry_kind,
    id: row.entry_id,
    actorId: row.actor_id,
    decision: row.decision,
    body: row.body,
    createdAt: toIso(row.created_at),
  }));
}

export async function recordReview(
  db: SqlClient,
  input: VersionInput & { decision: ReviewDecision; note: string },
): Promise<string> {
  const parsed = versionSchema
    .extend({ decision: z.enum(REVIEW_DECISIONS), note: z.string().max(1000) })
    .parse(input);
  const { rows } = await db.query<{ record_asset_review: string }>(
    'SELECT record_asset_review($1, $2, $3, $4, $5, $6) AS record_asset_review',
    [parsed.tokenHash, parsed.orgId, parsed.assetId, parsed.versionId, parsed.decision, parsed.note],
  );
  return rows[0]!.record_asset_review;
}

export async function addComment(db: SqlClient, input: VersionInput & { body: string }): Promise<string> {
  const parsed = versionSchema.extend({ body: z.string().trim().min(1).max(2000) }).parse(input);
  const { rows } = await db.query<{ add_asset_comment: string }>(
    'SELECT add_asset_comment($1, $2, $3, $4, $5) AS add_asset_comment',
    [parsed.tokenHash, parsed.orgId, parsed.assetId, parsed.versionId, parsed.body],
  );
  return rows[0]!.add_asset_comment;
}

export async function listNotifications(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; limit: number },
): Promise<NotificationItem[]> {
  const parsed = z.object({ ...authContext, limit: z.number().int().min(1).max(50) }).parse(input);
  const { rows } = await db.query<NotificationRow>(
    'SELECT * FROM list_notifications($1, $2, $3)',
    [parsed.tokenHash, parsed.orgId, parsed.limit],
  );
  return rows.map((row) => ({
    notificationId: row.notification_id,
    kind: row.kind,
    assetId: row.asset_id,
    assetVersionId: row.asset_version_id,
    createdAt: toIso(row.created_at),
    readAt: toIsoOrNull(row.read_at),
  }));
}

export async function markNotificationRead(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; notificationId: string },
): Promise<string> {
  const parsed = z.object({ ...authContext, notificationId: idSchema }).parse(input);
  const { rows } = await db.query<{ mark_notification_read: Date | string }>(
    'SELECT mark_notification_read($1, $2, $3) AS mark_notification_read',
    [parsed.tokenHash, parsed.orgId, parsed.notificationId],
  );
  return toIso(rows[0]!.mark_notification_read);
}
