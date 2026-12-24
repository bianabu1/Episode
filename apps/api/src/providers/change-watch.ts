// Provider and platform change watch (EP-1210, guide sections 8 and 12). Providers change models, prices, limits and terms without
// much notice. The watch compares each provider's current published facts with the last approved snapshot. Any difference is a
// change to review. Nothing is applied automatically, and a provider whose data terms changed is put back behind the verified
// data-terms gate until someone re-verifies it (EP-0412, G5).

export interface ProviderFacts {
  providerId: string;
  models: readonly string[];
  pricePerUnitCents: Readonly<Record<string, number>>;
  dataTermsVersion: string;
  limitsPerMinute: number;
}

export interface ChangeFinding {
  providerId: string;
  kind: 'model_added' | 'model_removed' | 'price_changed' | 'data_terms_changed' | 'limit_changed';
  detail: string;
  blocksCustomerData: boolean;
}

export function watchProvider(approved: ProviderFacts, current: ProviderFacts): ChangeFinding[] {
  const findings: ChangeFinding[] = [];
  const id = approved.providerId;
  for (const model of current.models) {
    if (!approved.models.includes(model)) findings.push({ providerId: id, kind: 'model_added', detail: `${model} is new`, blocksCustomerData: false });
  }
  for (const model of approved.models) {
    if (!current.models.includes(model)) findings.push({ providerId: id, kind: 'model_removed', detail: `${model} is no longer published`, blocksCustomerData: false });
  }
  for (const [model, price] of Object.entries(approved.pricePerUnitCents)) {
    const now = current.pricePerUnitCents[model];
    if (now !== undefined && now !== price) findings.push({ providerId: id, kind: 'price_changed', detail: `${model} ${price} -> ${now} cents per unit`, blocksCustomerData: false });
  }
  if (current.dataTermsVersion !== approved.dataTermsVersion) {
    findings.push({
      providerId: id,
      kind: 'data_terms_changed',
      detail: `data terms ${approved.dataTermsVersion} -> ${current.dataTermsVersion}; re-verification required`,
      blocksCustomerData: true,
    });
  }
  if (current.limitsPerMinute !== approved.limitsPerMinute) {
    findings.push({ providerId: id, kind: 'limit_changed', detail: `limit ${approved.limitsPerMinute} -> ${current.limitsPerMinute} per minute`, blocksCustomerData: false });
  }
  return findings;
}

// The customer-data gate: a provider is usable for customer data only when its terms have not changed since verification.
export function customerDataAllowed(findings: readonly ChangeFinding[]): boolean {
  return !findings.some((f) => f.blocksCustomerData);
}
