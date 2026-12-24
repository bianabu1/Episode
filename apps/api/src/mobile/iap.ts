// In-app purchase entitlements (EP-1303). The device sends a receipt; the server verifies it with the store before any entitlement
// is granted. A receipt the store does not confirm grants nothing. A transaction already applied grants nothing again. The store
// verifier is a port: the real one needs store credentials, and a test double stands in until then.

export interface StoreVerdict {
  valid: boolean;
  transactionId: string;
  productId: string;
}

export interface StoreVerifier {
  verify(receipt: string): Promise<StoreVerdict>;
}

export interface EntitlementStore {
  hasTransaction(transactionId: string): boolean;
  grant(transactionId: string, userId: string, productId: string): void;
}

export type PurchaseResult =
  | { status: 'granted'; productId: string }
  | { status: 'already_applied' }
  | { status: 'rejected'; reason: string };

export async function applyPurchase(input: { userId: string; receipt: string; verifier: StoreVerifier; store: EntitlementStore }): Promise<PurchaseResult> {
  const verdict = await input.verifier.verify(input.receipt);
  if (!verdict.valid) return { status: 'rejected', reason: 'the store did not confirm this receipt' };
  if (input.store.hasTransaction(verdict.transactionId)) return { status: 'already_applied' };
  input.store.grant(verdict.transactionId, input.userId, verdict.productId);
  return { status: 'granted', productId: verdict.productId };
}

// A test double for the store verifier. It confirms only receipts it was told about, so tests cannot pass by accident.
export function createTestStoreVerifier(known: ReadonlyMap<string, StoreVerdict>): StoreVerifier {
  return {
    async verify(receipt) {
      return known.get(receipt) ?? { valid: false, transactionId: '', productId: '' };
    },
  };
}
