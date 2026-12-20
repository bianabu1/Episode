import { describe, expect, it } from 'vitest';
import { createCampaignClient } from '../src/campaigns/campaign-client';
import { campaignErrorMessage, isCampaignDirty } from '../src/campaigns/campaign-state';
import type { Campaign } from '../src/campaigns/campaign-types';
import { ApiError, type ApiClient } from '../src/lib/api-client';

function recordingApi(response: unknown = {}) {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const api: ApiClient = {
    get: async <T>(path: string) => {
      calls.push({ method: 'GET', path });
      return response as T;
    },
    post: async <T>(path: string, body: unknown) => {
      calls.push({ method: 'POST', path, body });
      return response as T;
    },
    put: async <T>(path: string, body: unknown) => {
      calls.push({ method: 'PUT', path, body });
      return response as T;
    },
    patch: async <T>(path: string, body: unknown) => {
      calls.push({ method: 'PATCH', path, body });
      return response as T;
    },
  };
  return { api, calls };
}

const campaign: Campaign = {
  campaignId: 'c1',
  accountId: 'a1',
  briefId: null,
  title: 'Spring',
  objective: null,
  strategy: null,
  platforms: ['instagram'],
  budgetCents: 1000,
  budgetCurrency: 'USD',
  startsOn: null,
  endsOn: null,
  contentLanguage: 'en',
  status: 'draft',
  ownerId: 'u1',
  version: 3,
  updatedAt: '2025-01-01T00:00:00Z',
};

describe('campaign client', () => {
  it('encodes the list filter into the query string', async () => {
    const { api, calls } = recordingApi({ campaigns: [] });
    await createCampaignClient(api).list('org 1', { status: 'in_review', search: 'spring sale' });
    expect(calls[0]).toEqual({
      method: 'GET',
      path: '/organizations/org%201/campaigns?status=in_review&search=spring+sale',
    });
  });

  it('sends the expected version and target status when transitioning', async () => {
    const { api, calls } = recordingApi({ version: 4 });
    const result = await createCampaignClient(api).transition('org', 'c1', 3, 'in_review');
    expect(result).toEqual({ version: 4 });
    expect(calls[0]).toEqual({
      method: 'POST',
      path: '/organizations/org/campaigns/c1/transitions',
      body: { expectedVersion: 3, to: 'in_review' },
    });
  });
});

describe('campaign state helpers', () => {
  it('reports a draft as dirty only when an editable field differs', () => {
    const same = { ...campaign };
    expect(isCampaignDirty(campaign, same)).toBe(false);
    expect(isCampaignDirty(campaign, { ...same, platforms: ['x'] })).toBe(true);
  });

  it('maps a version conflict to a reload instruction', () => {
    const error = new ApiError(409, 'version_conflict', 'stale', 'req-1');
    expect(campaignErrorMessage(error)).toContain('Reload');
  });

  it('never shows upstream error text for validation or unknown codes', () => {
    expect(campaignErrorMessage(new ApiError(422, 'invalid_request', 'SQL: secret detail', 'req-2'))).not.toContain('SQL');
    expect(campaignErrorMessage(new ApiError(500, 'internal', 'stack trace', 'req-3'))).not.toContain('stack');
  });
});
