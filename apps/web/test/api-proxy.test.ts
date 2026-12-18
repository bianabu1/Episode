import { describe, expect, it } from 'vitest';
import { isAllowedApiPath, isAllowedMethod } from '../src/lib/api-proxy.ts';

const ORG = '3f1c2a4e-9b7d-4c6a-8e2f-1a2b3c4d5e6f';
const CAMPAIGN = '7a8b9c0d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';

describe('api proxy allowlist', () => {
  it('allows the identity and campaign paths the UI uses', () => {
    expect(isAllowedApiPath('/me')).toBe(true);
    expect(isAllowedApiPath('/organizations')).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns/${CAMPAIGN}`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns/${CAMPAIGN}/transitions`)).toBe(true);
  });

  it('refuses paths outside the allowlist, traversal, and non-UUID ids', () => {
    expect(isAllowedApiPath('/health/ready')).toBe(false);
    expect(isAllowedApiPath('/auth/logout')).toBe(false);
    expect(isAllowedApiPath(`/organizations/${ORG}/members`)).toBe(false);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns/../../me`)).toBe(false);
    expect(isAllowedApiPath(`/organizations/not-a-uuid/campaigns`)).toBe(false);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns/${CAMPAIGN}/extra`)).toBe(false);
  });

  it('allows only GET, POST and PATCH methods', () => {
    expect(isAllowedMethod('GET')).toBe(true);
    expect(isAllowedMethod('PATCH')).toBe(true);
    expect(isAllowedMethod('DELETE')).toBe(false);
    expect(isAllowedMethod('PUT')).toBe(false);
  });
});
