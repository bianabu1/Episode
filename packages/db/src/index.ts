import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { PGlite } from '@electric-sql/pglite';

// Minimal query surface shared by PGlite and transactions, so callers in other
// packages depend on this shape rather than on PGlite itself.
export interface SqlClient {
  query<R = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: R[] }>;
}

export interface TenantContext {
  orgId?: string;
}

export const MIGRATIONS_DIR = fileURLToPath(new URL('../../../database/migrations/', import.meta.url));

export async function migrate(db: PGlite, dir: string = MIGRATIONS_DIR): Promise<string[]> {
  await db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());',
  );
  const applied = new Set(
    (await db.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map((r) => r.version),
  );
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  const newlyApplied: string[] = [];
  for (const file of files) {
    if (applied.has(file)) {
      continue;
    }
    const sql = await readFile(`${dir}${file}`, 'utf8');
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
    });
    newlyApplied.push(file);
  }
  return newlyApplied;
}

// Runs fn as the restricted application role with the tenant org in effect for
// row-level security. The org setting is transaction-local so it cannot leak to
// the next request that reuses the connection. The acting user is never set here:
// it is resolved from a session token hash inside SECURITY DEFINER functions.
export async function withTenantContext<T>(
  db: PGlite,
  context: TenantContext,
  fn: (tx: SqlClient) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query('SET LOCAL ROLE episode_app');
    await tx.query("SELECT set_config('app.org_id', $1, true)", [context.orgId ?? '']);
    return fn(tx);
  });
}

// Writes an audit entry through audit_append. The actor is taken from the session
// token inside the database, so callers cannot attribute entries to another user.
export async function recordAudit(
  client: SqlClient,
  entry: { tokenHash: string; orgId: string; action: string; target?: string; correlationId?: string },
): Promise<void> {
  await client.query('SELECT audit_append($1, $2, $3, $4, $5)', [
    entry.tokenHash,
    entry.orgId,
    entry.action,
    entry.target ?? null,
    entry.correlationId ?? null,
  ]);
}

// RESET ROLE returns to the session (login) role, so a privileged login role would
// escape row-level security entirely (RT-0007). The check reads session_user, not
// current_user, because SET LOCAL ROLE changes current_user inside a transaction.
export async function assertLeastPrivilegeConnection(client: SqlClient): Promise<void> {
  const { rows } = await client.query<{ rolsuper: boolean; rolbypassrls: boolean; user: string }>(
    'SELECT rolsuper, rolbypassrls, session_user AS "user" FROM pg_roles WHERE rolname = session_user',
  );
  const role = rows[0]!;
  if (role.rolsuper || role.rolbypassrls) {
    throw new Error(
      `database role ${role.user} is superuser or bypasses RLS; connect with a least-privilege login role`,
    );
  }
}
