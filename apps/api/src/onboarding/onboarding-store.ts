import type { SqlClient } from '@episode/db';
import type { OnboardingFacts, WorkspaceKind } from './checklist.ts';

interface FactsRow {
  org_created_at: Date;
  workspace_kind: WorkspaceKind;
  member_count: number;
  latest_member_at: Date | null;
  brand_profile_at: Date | null;
  first_account_at: Date | null;
  account_created_at: Date | null;
  brief_at: Date | null;
  campaign_at: Date | null;
  approved_at: Date | null;
}

const toDate = (value: Date | null): Date | null => (value === null ? null : new Date(value));

// Throws a pg error with code 42501 (non-member or client viewer) or P0002 (unknown account).
export async function getOnboardingFacts(
  client: SqlClient,
  input: { tokenHash: string; orgId: string; accountId: string | null }
): Promise<OnboardingFacts> {
  const result = await client.query<FactsRow>('SELECT * FROM get_onboarding_facts($1, $2, $3)', [
    input.tokenHash,
    input.orgId,
    input.accountId,
  ]);
  const row = result.rows[0]!;
  return {
    orgCreatedAt: new Date(row.org_created_at),
    workspaceKind: row.workspace_kind,
    memberCount: row.member_count,
    latestMemberAt: toDate(row.latest_member_at),
    brandProfileAt: toDate(row.brand_profile_at),
    firstAccountAt: toDate(row.first_account_at),
    accountCreatedAt: toDate(row.account_created_at),
    briefAt: toDate(row.brief_at),
    campaignAt: toDate(row.campaign_at),
    approvedAt: toDate(row.approved_at),
  };
}
