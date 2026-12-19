import type { PGlite } from '@electric-sql/pglite';
import { withTenantContext, type SqlClient } from '@episode/db';
import { z } from 'zod';
import type { EmailSender } from './email-sender.ts';

// Notification preferences and email delivery (EP-0310, ADR 0036). Authorization and
// tenant scoping live in the SQL functions in migration 0013. Provider calls happen
// outside any database transaction.

export const NOTIFICATION_KINDS = ['review_decision', 'review_comment'] as const;
export const MAX_DELIVERY_ATTEMPTS = 5;

const idSchema = z.uuid();
const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

export interface NotificationPreference {
  kind: string;
  emailEnabled: boolean;
}

export interface DeliveryItem {
  deliveryId: string;
  notificationId: string;
  channel: string;
  status: string;
  attempts: number;
  lastError: string | null;
  updatedAt: string;
}

export interface ClaimedDelivery {
  deliveryId: string;
  recipientEmail: string;
  kind: string;
  assetId: string;
}

type PreferenceRow = { pref_kind: string; pref_email_enabled: boolean };
type DeliveryRow = {
  delivery_id: string;
  notification_id: string;
  channel: string;
  status: string;
  attempts: number;
  last_error: string | null;
  updated_at: Date | string;
};
type ClaimRow = { delivery_id: string; recipient_email: string; kind: string; asset_id: string };

const toIso = (value: Date | string): string => new Date(value).toISOString();

export async function getPreferences(
  db: SqlClient,
  input: { tokenHash: string; orgId: string },
): Promise<NotificationPreference[]> {
  const parsed = z.object(authContext).parse(input);
  const { rows } = await db.query<PreferenceRow>('SELECT * FROM get_notification_preferences($1, $2)', [
    parsed.tokenHash,
    parsed.orgId,
  ]);
  return rows.map((row) => ({ kind: row.pref_kind, emailEnabled: row.pref_email_enabled }));
}

export async function setPreference(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; kind: string; emailEnabled: boolean },
): Promise<void> {
  const parsed = z
    .object({ ...authContext, kind: z.enum(NOTIFICATION_KINDS), emailEnabled: z.boolean() })
    .parse(input);
  await db.query('SELECT set_notification_preference($1, $2, $3, $4)', [
    parsed.tokenHash,
    parsed.orgId,
    parsed.kind,
    parsed.emailEnabled,
  ]);
}

export async function listDeliveries(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; limit: number },
): Promise<DeliveryItem[]> {
  const parsed = z.object({ ...authContext, limit: z.number().int().min(1).max(50) }).parse(input);
  const { rows } = await db.query<DeliveryRow>('SELECT * FROM list_notification_deliveries($1, $2, $3)', [
    parsed.tokenHash,
    parsed.orgId,
    parsed.limit,
  ]);
  return rows.map((row) => ({
    deliveryId: row.delivery_id,
    notificationId: row.notification_id,
    channel: row.channel,
    status: row.status,
    attempts: row.attempts,
    lastError: row.last_error,
    updatedAt: toIso(row.updated_at),
  }));
}

// Worker entry points. These take no session token; the caller is trusted server code.
export async function claimEmailDeliveries(
  tx: SqlClient,
  input: { orgId: string; limit: number },
): Promise<ClaimedDelivery[]> {
  const parsed = z.object({ orgId: idSchema, limit: z.number().int().min(1).max(50) }).parse(input);
  const { rows } = await tx.query<ClaimRow>('SELECT * FROM claim_email_deliveries($1, $2)', [
    parsed.orgId,
    parsed.limit,
  ]);
  return rows.map((row) => ({
    deliveryId: row.delivery_id,
    recipientEmail: row.recipient_email,
    kind: row.kind,
    assetId: row.asset_id,
  }));
}

export async function recordDeliveryResult(
  tx: SqlClient,
  input: { orgId: string; deliveryId: string; sent: boolean },
): Promise<string> {
  const parsed = z
    .object({ orgId: idSchema, deliveryId: idSchema, sent: z.boolean() })
    .parse(input);
  const { rows } = await tx.query<{ record_delivery_result: string }>(
    'SELECT record_delivery_result($1, $2, $3) AS record_delivery_result',
    [parsed.orgId, parsed.deliveryId, parsed.sent],
  );
  return rows[0]!.record_delivery_result;
}

// Fixed, generic copy. Built from the kind only, so no asset names or comment text leave
// the product through email.
const EMAIL_COPY: Record<string, { subject: string; text: string }> = {
  review_decision: {
    subject: 'Episode: a review decision was recorded',
    text: 'A review decision was recorded on an asset you are involved with. Sign in to Episode to view it.',
  },
  review_comment: {
    subject: 'Episode: a new review comment',
    text: 'A new comment was added to an asset review. Sign in to Episode to view it.',
  },
};

export interface DispatchResult {
  claimed: number;
  sent: number;
  failed: number;
}

// Claims a batch for one org, sends each message outside any transaction, then records
// each result in its own tenant transaction. A provider failure marks the delivery as
// failed (or re-queues it) and never stores provider output.
export async function dispatchEmailDeliveries(
  db: PGlite,
  input: { orgId: string; sender: EmailSender; limit: number },
): Promise<DispatchResult> {
  const parsed = z
    .object({ orgId: idSchema, limit: z.number().int().min(1).max(50) })
    .parse({ orgId: input.orgId, limit: input.limit });
  const claimed = await withTenantContext(db, { orgId: parsed.orgId }, (tx) =>
    claimEmailDeliveries(tx, parsed),
  );
  const result: DispatchResult = { claimed: claimed.length, sent: 0, failed: 0 };
  for (const delivery of claimed) {
    const copy = EMAIL_COPY[delivery.kind] ?? {
      subject: 'Episode: notification',
      text: 'You have a new notification in Episode.',
    };
    let sent = true;
    try {
      await input.sender.send({ to: delivery.recipientEmail, subject: copy.subject, text: copy.text });
    } catch {
      sent = false;
    }
    await withTenantContext(db, { orgId: parsed.orgId }, (tx) =>
      recordDeliveryResult(tx, { orgId: parsed.orgId, deliveryId: delivery.deliveryId, sent }),
    );
    if (sent) {
      result.sent += 1;
    } else {
      result.failed += 1;
    }
  }
  return result;
}
