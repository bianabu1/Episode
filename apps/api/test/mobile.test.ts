import { describe, expect, it } from 'vitest';
import { type EntitlementStore, applyPurchase, createTestStoreVerifier } from '../src/mobile/iap.ts';
import { createMobileAuth } from '../src/mobile/auth.ts';

// EP-1302: a refresh token is single-use, and reuse of a retired token revokes the whole session family.
// EP-1303: an unconfirmed receipt grants nothing; a transaction is applied once.

describe('mobile refresh tokens (EP-1302)', () => {
  it('rotates the refresh token on use, and the new access token works', () => {
    let ms = 0;
    const auth = createMobileAuth(() => ms);
    const first = auth.signIn('user-1');
    const second = auth.refresh(first.refreshToken);
    expect(second).toHaveProperty('accessToken');
    expect(auth.isAccessValid((second as { accessToken: string }).accessToken)).toBe(true);
  });

  it('revokes the whole family when a retired refresh token is presented again', () => {
    const auth = createMobileAuth(() => 0);
    const first = auth.signIn('user-1');
    const rotated = auth.refresh(first.refreshToken) as { accessToken: string; refreshToken: string };
    expect(auth.refresh(first.refreshToken)).toEqual({ revoked: true });
    expect(auth.refresh(rotated.refreshToken)).toEqual({ revoked: true });
    expect(auth.isAccessValid(rotated.accessToken)).toBe(false);
  });

  it('expires an access token after its lifetime', () => {
    let ms = 0;
    const auth = createMobileAuth(() => ms, 1_000);
    const tokens = auth.signIn('user-1');
    expect(auth.isAccessValid(tokens.accessToken)).toBe(true);
    ms = 1_000;
    expect(auth.isAccessValid(tokens.accessToken)).toBe(false);
  });
});

describe('in-app purchase entitlements (EP-1303)', () => {
  const verifier = createTestStoreVerifier(
    new Map([['receipt-ok', { valid: true, transactionId: 'tx-1', productId: 'pro_monthly' }]]),
  );
  const memory = (): EntitlementStore & { grants: string[] } => {
    const seen = new Set<string>();
    const grants: string[] = [];
    return {
      grants,
      hasTransaction: (id) => seen.has(id),
      grant: (id, user, product) => {
        seen.add(id);
        grants.push(`${user}:${product}`);
      },
    };
  };

  it('grants an entitlement only for a receipt the store confirms', async () => {
    const store = memory();
    expect(await applyPurchase({ userId: 'u1', receipt: 'receipt-ok', verifier, store })).toEqual({ status: 'granted', productId: 'pro_monthly' });
    expect(await applyPurchase({ userId: 'u1', receipt: 'forged', verifier, store })).toMatchObject({ status: 'rejected' });
    expect(store.grants).toEqual(['u1:pro_monthly']);
  });

  it('applies a transaction once, however many times it is sent', async () => {
    const store = memory();
    await applyPurchase({ userId: 'u1', receipt: 'receipt-ok', verifier, store });
    expect(await applyPurchase({ userId: 'u1', receipt: 'receipt-ok', verifier, store })).toEqual({ status: 'already_applied' });
    expect(store.grants).toHaveLength(1);
  });
});
