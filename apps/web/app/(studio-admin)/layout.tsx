import type { ReactNode } from 'react';
import { WorkspaceShell } from '../../src/shell/WorkspaceShell';
import { PLACEHOLDER_CURRENT_ORG_ID, PLACEHOLDER_ORGANIZATIONS } from '../../src/shell/placeholder-organizations';

export default function StudioAdminLayout({ children }: { children: ReactNode }) {
  return (
    <WorkspaceShell
      surface="studio-admin"
      organizations={PLACEHOLDER_ORGANIZATIONS}
      currentOrgId={PLACEHOLDER_CURRENT_ORG_ID}
    >
      {children}
    </WorkspaceShell>
  );
}
