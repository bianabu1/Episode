import type { ReactNode } from 'react';

export default function SharedLayout({ children }: { children: ReactNode }) {
  return <main data-surface="shared">{children}</main>;
}
