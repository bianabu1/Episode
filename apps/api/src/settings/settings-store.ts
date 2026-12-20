import type { SqlClient } from '@episode/db';
import { z } from 'zod';

// Settings store (EP-0312). Who may read or change settings, revoke sessions, or record data
// requests is decided in the SQL functions in migration 0016. This layer validates input and
// maps rows to API shapes.

const idSchema = z.uuid();
const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

export const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
export const DATA_REQUEST_KINDS = ['export', 'deletion'] as const;

export interface OrganizationSettings {
  timeZone: string;
  dateFormat: (typeof DATE_FORMATS)[number];
  contentLanguage: string;
}

export interface DataRequest {
  requestId: string;
  kind: (typeof DATA_REQUEST_KINDS)[number];
  status: string;
  createdAt: string;
}

export const settingsUpdateSchema = z
  .object({
    timeZone: z.string().trim().min(1).max(64),
    dateFormat: z.enum(DATE_FORMATS),
    contentLanguage: z
      .string()
      .max(10)
      .regex(/^[a-z]{2}(-[A-Z]{2})?$/),
  })
  .strict();

export async function getOrganizationSettings(
  db: SqlClient,
  input: { tokenHash: string; orgId: string },
): Promise<OrganizationSettings> {
  const parsed = z.object(authContext).parse(input);
  const { rows } = await db.query<{
    time_zone: string;
    date_format: OrganizationSettings['dateFormat'];
    content_language: string;
  }>('SELECT time_zone, date_format, content_language FROM get_organization_settings($1, $2)', [
    parsed.tokenHash,
    parsed.orgId,
  ]);
  const row = rows[0]!;
  return { timeZone: row.time_zone, dateFormat: row.date_format, contentLanguage: row.content_language };
}

export async function setOrganizationSettings(
  db: SqlClient,
  input: { tokenHash: string; orgId: string } & z.infer<typeof settingsUpdateSchema>,
): Promise<void> {
  const parsed = z.object(authContext).extend(settingsUpdateSchema.shape).parse(input);
  await db.query('SELECT set_organization_settings($1, $2, $3, $4, $5)', [
    parsed.tokenHash,
    parsed.orgId,
    parsed.timeZone,
    parsed.dateFormat,
    parsed.contentLanguage,
  ]);
}

export async function revokeMemberSessions(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; userId: string },
): Promise<number> {
  const parsed = z.object({ ...authContext, userId: idSchema }).parse(input);
  const { rows } = await db.query<{ revoked: number | string }>(
    'SELECT revoke_member_sessions($1, $2, $3) AS revoked',
    [parsed.tokenHash, parsed.orgId, parsed.userId],
  );
  return Number(rows[0]!.revoked);
}

export async function createDataRequest(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; kind: (typeof DATA_REQUEST_KINDS)[number] },
): Promise<string> {
  const parsed = z.object({ ...authContext, kind: z.enum(DATA_REQUEST_KINDS) }).parse(input);
  const { rows } = await db.query<{ create_data_request: string }>(
    'SELECT create_data_request($1, $2, $3) AS create_data_request',
    [parsed.tokenHash, parsed.orgId, parsed.kind],
  );
  return rows[0]!.create_data_request;
}

export async function listDataRequests(db: SqlClient, input: { tokenHash: string; orgId: string }): Promise<DataRequest[]> {
  const parsed = z.object(authContext).parse(input);
  const { rows } = await db.query<{ id: string; kind: DataRequest['kind']; status: string; created_at: string | Date }>(
    'SELECT id, kind, status, created_at FROM list_data_requests($1, $2)',
    [parsed.tokenHash, parsed.orgId],
  );
  return rows.map((row) => ({
    requestId: row.id,
    kind: row.kind,
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}
