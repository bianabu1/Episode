import type { ReactNode } from 'react';

export default function PlatformAdminLayout({ children }: { children: ReactNode }) {
  return <main data-surface="platform-admin">{children}</main>;
}
