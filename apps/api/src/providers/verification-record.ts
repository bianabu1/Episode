// Provider verification record (EP-0412). One record per provider holds the 13 items from docs/integrations/PROVIDER_VERIFICATION.md.
// An item counts as confirmed only with an official source and the date it was read, so a value typed in from a snippet cannot
// pass. A provider is routable only when every item the routing engine depends on is confirmed (price, unit, price version, limits,
// data use, regions), and its data terms are verified.

export const VERIFICATION_ITEMS = [
  'price_source',
  'price_unit',
  'price_version',
  'rate_limits',
  'concurrency',
  'output_limits',
  'latency',
  'availability',
  'capability_claims',
  'commercial_use',
  'data_use',
  'consent',
  'regions',
] as const;
export type VerificationItem = (typeof VERIFICATION_ITEMS)[number];

// Items the routing engine cannot work without. Consent is needed only for avatar and voice capabilities, so it is checked per record.
export const REQUIRED_FOR_ROUTING: readonly VerificationItem[] = ['price_source', 'price_unit', 'price_version', 'rate_limits', 'data_use', 'regions'];

export interface ItemEvidence {
  status: 'unconfirmed' | 'confirmed';
  source?: string; // official URL or document
  readOn?: string; // ISO date the source was read
}

export interface ProviderVerificationRecord {
  providerId: string;
  items: Partial<Record<VerificationItem, ItemEvidence>>;
  dataTermsVerified: boolean;
}

export function isConfirmed(record: ProviderVerificationRecord, item: VerificationItem): boolean {
  const evidence = record.items[item];
  return evidence?.status === 'confirmed' && Boolean(evidence.source?.trim()) && isIsoDate(evidence.readOn);
}

export function missingItems(record: ProviderVerificationRecord, needed: readonly VerificationItem[] = REQUIRED_FOR_ROUTING): VerificationItem[] {
  return needed.filter((item) => !isConfirmed(record, item));
}

export type RoutableCheck = { routable: true } | { routable: false; missing: VerificationItem[]; reason: 'items_unconfirmed' | 'data_terms_unverified' };

export function checkRoutable(record: ProviderVerificationRecord): RoutableCheck {
  const missing = missingItems(record);
  if (missing.length > 0) return { routable: false, missing, reason: 'items_unconfirmed' };
  if (!record.dataTermsVerified) return { routable: false, missing: [], reason: 'data_terms_unverified' };
  return { routable: true };
}

function isIsoDate(value: string | undefined): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}
