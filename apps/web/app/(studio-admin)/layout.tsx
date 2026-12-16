import type { ReactNode } from 'react';

export default function StudioAdminLayout({ children }: { children: ReactNode }) {
  return <main data-surface="studio-admin">{children}</main>;
}
