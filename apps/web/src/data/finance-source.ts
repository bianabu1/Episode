import type { FinanceInputs } from '../finance/finance-view';
import type { ApiClient } from '../lib/api-client';

// A screen reads its figures through this port. The fixture source keeps the screen working before the live route exists;
// the API source is ready for when the platform finance route is built.
export interface FinanceDataSource {
  load(): Promise<FinanceInputs>;
}

export function createFixtureFinanceSource(inputs: FinanceInputs): FinanceDataSource {
  return { load: async () => inputs };
}

export function createApiFinanceSource(client: ApiClient, period: string): FinanceDataSource {
  return { load: () => client.get<FinanceInputs>(`/ops/finance?period=${encodeURIComponent(period)}`) };
}
