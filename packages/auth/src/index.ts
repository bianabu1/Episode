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

export async function registerUser(client: SqlClient, email: string, password: string): Promise<string> {
  const hash = await hashPassword(password);
  const result = await client.query<{ id: string }>('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [
    normalizeEmail(email),
    hash,
  ]);
  return result.rows[0]!.id;
}

// Opaque tokens: 32 random bytes to the client, SHA-256 hash stored. A database
// leak therefore does not expose usable session tokens.
function hashToken(token: string): string {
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
  await client.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    hashToken(token),
    userId,
    expiresAt.toISOString(),
  ]);
  return token;
}

export async function login(
  client: SqlClient,
  email: string,
  password: string,
  ttlHours: number,
  now: Date = new Date(),
): Promise<{ token: string; userId: string } | null> {
  const result = await client.query<{ id: string; password_hash: string }>(
    'SELECT id, password_hash FROM users WHERE email = $1',
    [normalizeEmail(email)],
  );
  const user = result.rows[0];
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) {
    return null;
  }
  const token = await createSession(client, user.id, ttlHours, now);
  return { token, userId: user.id };
}

export async function resolveSession(client: SqlClient, token: string, now: Date = new Date()): Promise<string | null> {
  const result = await client.query<{ user_id: string }>(
    'SELECT user_id FROM sessions WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > $2',
    [hashToken(token), now.toISOString()],
  );
  return result.rows[0]?.user_id ?? null;
}

export async function revokeSession(client: SqlClient, token: string, now: Date = new Date()): Promise<void> {
  await client.query('UPDATE sessions SET revoked_at = $2 WHERE token_hash = $1 AND revoked_at IS NULL', [
    hashToken(token),
    now.toISOString(),
  ]);
}

export async function getMembership(client: SqlClient, orgId: string, userId: string): Promise<Membership | null> {
  const result = await client.query<{ org_id: string; role: string }>(
    'SELECT org_id, role FROM memberships WHERE org_id = $1 AND user_id = $2',
    [orgId, userId],
  );
  const row = result.rows[0];
  if (!row || !isOrgRole(row.role)) {
    return null;
  }
  return { organizationId: row.org_id, role: row.role as OrgRole };
}
