import type { SqlClient } from '@episode/db';
import { z } from 'zod';

// Executive overview store (EP-0311). Role scoping and counting happen in SQL
// (migration 0015). This layer validates input and maps the JSON to API shapes.

const idSchema = z.uuid();

export const CAMPAIGN_STATUSES = ['draft', 'in_review', 'approved', 'active', 'paused', 'completed'] as const;

export interface ExecutiveOverview {
  campaigns: Record<(typeof CAMPAIGN_STATUSES)[number], number>;
  assets: { awaitingReview: number; needsRevision: number; approved: number };
  unreadNotifications: number;
}

type OverviewJson = {
  campaigns: Record<string, number | string>;
  assets: { awaiting_review: number | string; needs_revision: number | string; approved: number | string };
  unread_notifications: number | string;
};

export async function getExecutiveOverview(
  db: SqlClient,
  input: { tokenHash: string; orgId: string },
): Promise<ExecutiveOverview> {
  const parsed = z.object({ tokenHash: z.string().length(64), orgId: idSchema }).parse(input);
  const { rows } = await db.query<{ get_executive_overview: OverviewJson }>(
    'SELECT get_executive_overview($1, $2) AS get_executive_overview',
    [parsed.tokenHash, parsed.orgId],
  );
  const json = rows[0]!.get_executive_overview;
  const campaigns = {} as ExecutiveOverview['campaigns'];
  for (const status of CAMPAIGN_STATUSES) campaigns[status] = Number(json.campaigns[status] ?? 0);
  return {
    campaigns,
    assets: {
      awaitingReview: Number(json.assets.awaiting_review),
      needsRevision: Number(json.assets.needs_revision),
      approved: Number(json.assets.approved),
    },
    unreadNotifications: Number(json.unread_notifications),
  };
}
