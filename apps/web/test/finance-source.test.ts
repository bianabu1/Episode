import { describe, expect, it } from 'vitest';
import { createApiFinanceSource, createFixtureFinanceSource } from '../src/data/finance-source';
import { createApiClient } from '../src/lib/api-client';

describe('finance data source (section 3 data layer)', () => {
  it('returns the fixture figures unchanged', async () => {
    const inputs = { finalizedTotalCents: 1, unmatchedRecords: 0, humanReviewed: true, failureCosts: [] };
    expect(await createFixtureFinanceSource(inputs).load()).toEqual(inputs);
  });

  it('reads the platform finance route through the API client', async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({ finalizedTotalCents: 5, unmatchedRecords: 0, humanReviewed: false, failureCosts: [] }), {
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;
    const client = createApiClient({ baseUrl: 'http://api.test', timeoutMs: 1000, fetchImpl });
    const inputs = await createApiFinanceSource(client, '2026-11').load();
    expect(calls).toEqual(['http://api.test/ops/finance?period=2026-11']);
    expect(inputs.finalizedTotalCents).toBe(5);
  });
});
