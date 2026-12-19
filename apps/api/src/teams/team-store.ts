import type { SqlClient } from '@episode/db';
import { z } from 'zod';

// Team store (EP-0309). Who may read or change studios, and which members count as agency
// members, is decided in the SQL functions in migration 0012. This layer validates input and
// maps the team overview JSON to API shapes.

const idSchema = z.uuid();
const authContext = { tokenHash: z.string().length(64), orgId: idSchema };

export interface StudioMember {
  userId: string;
  email: string;
  role: string;
}

export interface StudioWorkload {
  draft: number;
  inReview: number;
  approved: number;
  active: number;
  paused: number;
}

export interface StudioSummary {
  studioId: string;
  name: string;
  createdAt: string;
  members: StudioMember[];
  workload: StudioWorkload;
}

export interface TeamOverview {
  studios: StudioSummary[];
  unassignedOpenCampaigns: number;
}

type TeamOverviewJson = {
  studios: Array<{
    studio_id: string;
    name: string;
    created_at: string;
    members: Array<{ user_id: string; email: string; role: string }>;
    workload: { draft: number; in_review: number; approved: number; active: number; paused: number };
  }>;
  unassigned_open_campaigns: number | string;
};

export async function getTeamOverview(db: SqlClient, input: { tokenHash: string; orgId: string }): Promise<TeamOverview> {
  const parsed = z.object(authContext).parse(input);
  const { rows } = await db.query<{ get_team_overview: TeamOverviewJson }>(
    'SELECT get_team_overview($1, $2) AS get_team_overview',
    [parsed.tokenHash, parsed.orgId],
  );
  const json = rows[0]!.get_team_overview;
  return {
    studios: json.studios.map((studio) => ({
      studioId: studio.studio_id,
      name: studio.name,
      createdAt: new Date(studio.created_at).toISOString(),
      members: studio.members.map((member) => ({ userId: member.user_id, email: member.email, role: member.role })),
      workload: {
        draft: Number(studio.workload.draft),
        inReview: Number(studio.workload.in_review),
        approved: Number(studio.workload.approved),
        active: Number(studio.workload.active),
        paused: Number(studio.workload.paused),
      },
    })),
    unassignedOpenCampaigns: Number(json.unassigned_open_campaigns),
  };
}

export async function createStudio(db: SqlClient, input: { tokenHash: string; orgId: string; name: string }): Promise<string> {
  const parsed = z.object({ ...authContext, name: z.string().trim().min(1).max(120) }).parse(input);
  const { rows } = await db.query<{ create_studio: string }>(
    'SELECT create_studio($1, $2, $3) AS create_studio',
    [parsed.tokenHash, parsed.orgId, parsed.name],
  );
  return rows[0]!.create_studio;
}

export async function addStudioMember(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; studioId: string; userId: string },
): Promise<void> {
  const parsed = z.object({ ...authContext, studioId: idSchema, userId: idSchema }).parse(input);
  await db.query('SELECT add_studio_member($1, $2, $3, $4)', [
    parsed.tokenHash,
    parsed.orgId,
    parsed.studioId,
    parsed.userId,
  ]);
}

export async function removeStudioMember(
  db: SqlClient,
  input: { tokenHash: string; orgId: string; studioId: string; userId: string },
): Promise<void> {
  const parsed = z.object({ ...authContext, studioId: idSchema, userId: idSchema }).parse(input);
  await db.query('SELECT remove_studio_member($1, $2, $3, $4)', [
    parsed.tokenHash,
    parsed.orgId,
    parsed.studioId,
    parsed.userId,
  ]);
}

export async function assignCampaignStudio(
  db: SqlClient,
  input: {
    tokenHash: string;
    orgId: string;
    campaignId: string;
    studioId: string | null;
    expectedVersion: number;
  },
): Promise<number> {
  const parsed = z
    .object({
      ...authContext,
      campaignId: idSchema,
      studioId: idSchema.nullable(),
      expectedVersion: z.number().int().min(1),
    })
    .parse(input);
  const { rows } = await db.query<{ assign_campaign_studio: number }>(
    'SELECT assign_campaign_studio($1, $2, $3, $4, $5) AS assign_campaign_studio',
    [parsed.tokenHash, parsed.orgId, parsed.campaignId, parsed.studioId, parsed.expectedVersion],
  );
  return rows[0]!.assign_campaign_studio;
}
