import { randomBytes, scrypt as scryptCallback, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { SqlClient } from '@episode/db';
import type { Membership, OrgRole } from '@episode/permissions';
import { isOrgRole } from '@episode/permissions';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number },
) => Promise<Buffer>;

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 } as const;
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 256;

// Used when the email is unknown so login takes the same time either way.
const DUMMY_HASH = `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${randomBytes(16).toString('base64')}$${randomBytes(64).toString('base64')}`;

export function validatePassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new AuthError('password_policy', `Password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters.`);
  }
}

export async function hashPassword(password: string): Promise<string> {
  validatePassword(password);
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, n, r, p, saltB64, hashB64] = parts as [string, string, string, string, string, string];
  const expected = Buffer.from(hashB64, 'base64');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export class AuthError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Unique violations are reported with a generic message so a caller cannot tell
// whether an email is already registered (RT-0005).
export async function registerUser(client: SqlClient, email: string, password: string): Promise<string> {
  const hash = await hashPassword(password);
  try {
    const result = await client.query<{ auth_register_user: string }>('SELECT auth_register_user($1, $2)', [
      normalizeEmail(email),
      hash,
    ]);
    return result.rows[0]!.auth_register_user;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AuthError('registration_failed', 'Registration could not be completed.');
    }
    throw error;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '23505';
}

export interface OrganizationSummary {
  id: string;
  slug: string;
  name: string;
  role: OrgRole;
}

export async function listOrganizations(client: SqlClient, token: string): Promise<OrganizationSummary[]> {
  const result = await client.query<{ id: string; slug: string; name: string; role: string }>(
    'SELECT id, slug, name, role FROM auth_list_organizations($1)',
    [hashToken(token)],
  );
  return result.rows.filter((r) => isOrgRole(r.role)).map((r) => ({ ...r, role: r.role as OrgRole }));
}

export type WorkspaceKind = 'agency' | 'direct_brand';

export async function createOrganization(
  client: SqlClient,
  token: string,
  slug: string,
  name: string,
  kind: WorkspaceKind = 'agency',
): Promise<string> {
  try {
    const result = await client.query<{ create_organization: string }>('SELECT create_organization($1, $2, $3, $4)', [
      hashToken(token),
      slug,
      name,
      kind,
    ]);
    return result.rows[0]!.create_organization;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AuthError('organization_failed', 'Organization could not be created.');
    }
    throw error;
  }
}


// Opaque tokens: 32 random bytes to the client, SHA-256 hash stored. A database
// leak therefore does not expose usable session tokens.
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(
  client: SqlClient,
  userId: string,
  ttlHours: number,
  now: Date = new Date(),
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);
  await client.query('SELECT auth_create_session($1, $2, $3)', [userId, hashToken(token), expiresAt.toISOString()]);
  return token;
}

export async function login(
  client: SqlClient,
  email: string,
  password: string,
  ttlHours: number,
  now: Date = new Date(),
): Promise<{ token: string; userId: string } | null> {
  const normalized = normalizeEmail(email);
  // The attempt is counted before the password is checked, so concurrent guesses
  // cannot all slip past the lock. A locked email gets the same work factor and the
  // same null result as a wrong password, so the lock does not reveal the account.
  const reserved = await reserveLoginAttempt(client, normalized);
  const result = await client.query<{ id: string; password_hash: string }>(
    'SELECT id, password_hash FROM auth_lookup_user($1)',
    [normalized],
  );
  const user = result.rows[0];
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
  if (!reserved || !user || !ok) {
    return null;
  }
  await client.query('SELECT auth_login_clear_failures($1)', [normalized]);
  const token = await createSession(client, user.id, ttlHours, now);
  return { token, userId: user.id };
}

async function reserveLoginAttempt(client: SqlClient, normalizedEmail: string): Promise<boolean> {
  const result = await client.query<{ auth_login_reserve: boolean }>('SELECT auth_login_reserve($1)', [normalizedEmail]);
  return result.rows[0]?.auth_login_reserve === true;
}

// The database clock decides expiry, so callers cannot pass an old timestamp (RT-0006).
export async function resolveSession(client: SqlClient, token: string): Promise<string | null> {
  const result = await client.query<{ user_id: string | null }>('SELECT auth_resolve_session($1) AS user_id', [
    hashToken(token),
  ]);
  return result.rows[0]?.user_id ?? null;
}

export async function revokeSession(client: SqlClient, token: string): Promise<void> {
  await client.query('SELECT auth_revoke_session($1)', [hashToken(token)]);
}

export async function getMembership(client: SqlClient, token: string, orgId: string): Promise<Membership | null> {
  const result = await client.query<{ org_id: string; role: string }>('SELECT org_id, role FROM auth_list_memberships($1)', [
    hashToken(token),
  ]);
  const row = result.rows.find((r) => r.org_id === orgId);
  if (!row || !isOrgRole(row.role)) {
    return null;
  }
  return { organizationId: row.org_id, role: row.role as OrgRole };
}
