// Mobile refresh tokens (EP-1302). A refresh token is single-use: using it issues a new one and retires the old. If a retired token
// is presented again, it is a sign it was copied, so every token in that session family is revoked and the user must sign in again.

import { createHash, randomBytes } from 'node:crypto';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

export interface MobileAuth {
  signIn(userId: string): IssuedTokens;
  refresh(refreshToken: string): IssuedTokens | { revoked: true };
  isAccessValid(accessToken: string): boolean;
}

const hash = (value: string): string => createHash('sha256').update(value).digest('hex');

export function createMobileAuth(now: () => number, accessTtlMs = 15 * 60_000): MobileAuth {
  // refresh hash -> family id; family id -> { userId, live refresh hash, revoked }
  const byRefresh = new Map<string, string>();
  const families = new Map<string, { userId: string; liveRefresh: string; revoked: boolean }>();
  const accesses = new Map<string, { familyId: string; expiresAt: number }>();
  let sequence = 0;

  const issue = (familyId: string, userId: string): IssuedTokens => {
    const refreshToken = randomBytes(32).toString('hex');
    const accessToken = randomBytes(32).toString('hex');
    families.get(familyId)!.liveRefresh = hash(refreshToken);
    byRefresh.set(hash(refreshToken), familyId);
    accesses.set(hash(accessToken), { familyId, expiresAt: now() + accessTtlMs });
    return { accessToken, refreshToken };
  };

  return {
    signIn(userId) {
      sequence += 1;
      const familyId = `family-${sequence}`;
      families.set(familyId, { userId, liveRefresh: '', revoked: false });
      return issue(familyId, userId);
    },
    refresh(refreshToken) {
      const familyId = byRefresh.get(hash(refreshToken));
      if (!familyId) return { revoked: true };
      const family = families.get(familyId)!;
      if (family.revoked) return { revoked: true };
      if (family.liveRefresh !== hash(refreshToken)) {
        // A retired token came back: revoke the whole family.
        family.revoked = true;
        return { revoked: true };
      }
      return issue(familyId, family.userId);
    },
    isAccessValid(accessToken) {
      const access = accesses.get(hash(accessToken));
      if (!access) return false;
      if (now() >= access.expiresAt) return false;
      return !families.get(access.familyId)!.revoked;
    },
  };
}
