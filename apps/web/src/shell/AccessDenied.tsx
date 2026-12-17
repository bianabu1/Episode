import Link from 'next/link';

export function AccessDenied() {
  return (
    <section role="alert" aria-labelledby="access-denied-title">
      <h1 id="access-denied-title">You do not have access to this page</h1>
      <p>Your account does not have the permissions this page requires. Ask an organization owner for access.</p>
      <Link href="/">Return to your workspace</Link>
    </section>
  );
}
