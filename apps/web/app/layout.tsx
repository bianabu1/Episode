import type { ReactNode } from 'react';
import '../src/design/tokens.css';
import '../src/design/components.css';

export const metadata = {
  title: 'EPISODE',
  description: 'EPISODE multi-agent creative and marketing operating system',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
