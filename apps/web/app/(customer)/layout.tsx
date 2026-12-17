import type { ReactNode } from 'react';
import { WorkspaceShell } from '../../src/shell/WorkspaceShell';
import { PLACEHOLDER_CURRENT_ORG_ID, PLACEHOLDER_ORGANIZATIONS } from '../../src/shell/placeholder-organizations';

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <WorkspaceShell
      surface="customer"
      organizations={PLACEHOLDER_ORGANIZATIONS}
      currentOrgId={PLACEHOLDER_CURRENT_ORG_ID}
    >
      {children}
    </WorkspaceShell>
  );
}
