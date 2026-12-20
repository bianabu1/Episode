import type { SqlClient } from '@episode/db';

export type WorkspaceKind = 'agency' | 'direct_brand';

export interface Workspace {
  kind: WorkspaceKind;
  selfApprovalAllowed: boolean;
}

// Throws a pg error with code 42501 for non-members (mapped to 404 by the route).
export async function getWorkspace(client: SqlClient, input: { tokenHash: string; orgId: string }): Promise<Workspace> {
  const result = await client.query<{ workspace_kind: WorkspaceKind; self_approval_allowed: boolean }>(
    'SELECT workspace_kind, self_approval_allowed FROM get_workspace($1, $2)',
    [input.tokenHash, input.orgId],
  );
  const row = result.rows[0]!;
  return { kind: row.workspace_kind, selfApprovalAllowed: row.self_approval_allowed };
}
