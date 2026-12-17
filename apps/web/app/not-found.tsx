import Link from 'next/link';

export default function NotFound() {
  return (
    <main data-surface="not-found">
      <h1>Page not found</h1>
      <p>The page you asked for does not exist or has moved.</p>
      <Link href="/">Go to your workspace</Link>
    </main>
  );
}
