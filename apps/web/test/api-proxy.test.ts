import { describe, expect, it } from 'vitest';
import { isAllowedApiPath, isAllowedMethod, isSameOriginMutation } from '../src/lib/api-proxy.ts';

const ORG = '3f1c2a4e-9b7d-4c6a-8e2f-1a2b3c4d5e6f';
const CAMPAIGN = '7a8b9c0d-1e2f-4a3b-9c8d-7e6f5a4b3c2d';

describe('api proxy allowlist', () => {
  it('allows the identity and campaign paths the UI uses', () => {
    expect(isAllowedApiPath('/me')).toBe(true);
    expect(isAllowedApiPath('/organizations')).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/accounts`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns/${CAMPAIGN}`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns/${CAMPAIGN}/transitions`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/overview`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/settings`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/data-requests`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/members/${CAMPAIGN}/sessions/revoke`)).toBe(true);
  });

  it('allows the asset paths the upload UI uses and no others', () => {
    const ASSET = '0b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e';
    expect(isAllowedApiPath('/asset-types')).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/assets`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/assets/duplicates`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/assets/${ASSET}/versions`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/assets/${ASSET}/archive`)).toBe(true);
    expect(isAllowedApiPath(`/organizations/${ORG}/assets/${ASSET}/relationships`)).toBe(false);
    expect(isAllowedApiPath(`/organizations/${ORG}/assets/${ASSET}/versions/${CAMPAIGN}/content`)).toBe(false);
  });

  it('refuses paths outside the allowlist, traversal, and non-UUID ids', () => {
    expect(isAllowedApiPath('/health/ready')).toBe(false);
    expect(isAllowedApiPath('/auth/logout')).toBe(false);
    expect(isAllowedApiPath(`/organizations/${ORG}/members`)).toBe(false);
    expect(isAllowedApiPath(`/organizations/${ORG}/members/not-a-uuid/sessions/revoke`)).toBe(false);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns/../../me`)).toBe(false);
    expect(isAllowedApiPath(`/organizations/not-a-uuid/campaigns`)).toBe(false);
    expect(isAllowedApiPath(`/organizations/${ORG}/campaigns/${CAMPAIGN}/extra`)).toBe(false);
  });

  it('allows only GET, POST, PUT and PATCH methods', () => {
    expect(isAllowedMethod('GET')).toBe(true);
    expect(isAllowedMethod('PATCH')).toBe(true);
    expect(isAllowedMethod('PUT')).toBe(true);
    expect(isAllowedMethod('DELETE')).toBe(false);
  });

  it('requires a same-origin Origin header for state-changing methods only', () => {
    const base = { origin: null, host: null, protocol: 'https', fetchSite: null };
    expect(isSameOriginMutation({ ...base, method: 'GET' })).toBe(true);
    expect(
      isSameOriginMutation({ ...base, method: 'POST', origin: 'https://app.example.com', host: 'app.example.com' }),
    ).toBe(true);
    expect(
      isSameOriginMutation({ ...base, method: 'PATCH', origin: 'http://localhost:3000', host: 'localhost:3000', protocol: 'http' }),
    ).toBe(true);
    expect(isSameOriginMutation({ ...base, method: 'POST', origin: 'https://evil.example', host: 'app.example.com' })).toBe(false);
    expect(isSameOriginMutation({ ...base, method: 'POST', origin: null, host: 'app.example.com' })).toBe(false);
    expect(isSameOriginMutation({ ...base, method: 'POST', origin: 'not a url', host: 'app.example.com' })).toBe(false);
    expect(isSameOriginMutation({ ...base, method: 'POST', origin: 'https://app.example.com', host: null })).toBe(false);
  });

  it('refuses a scheme mismatch and any non same-origin Sec-Fetch-Site', () => {
    const base = { method: 'POST', origin: 'https://app.example.com', host: 'app.example.com', protocol: 'https', fetchSite: null };
    expect(isSameOriginMutation({ ...base, protocol: 'http' })).toBe(false);
    expect(isSameOriginMutation({ ...base, fetchSite: 'same-origin' })).toBe(true);
    expect(isSameOriginMutation({ ...base, fetchSite: 'cross-site' })).toBe(false);
    expect(isSameOriginMutation({ ...base, fetchSite: 'same-site' })).toBe(false);
  });
});
