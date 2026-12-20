import { describe, expect, it } from 'vitest';
import { createSettingsClient } from '../src/settings/settings-client';
import { settingsErrorMessage } from '../src/settings/settings-state';
import { ApiError, type ApiClient } from '../src/lib/api-client';

function recordingApi(response: unknown = {}) {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const api: ApiClient = {
    get: async <T>(path: string) => {
      calls.push({ method: 'GET', path });
      return response as T;
    },
    post: async <T>(path: string, body?: unknown) => {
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

describe('settings client', () => {
  it('reads settings for the organization', async () => {
    const { api, calls } = recordingApi({ timeZone: 'UTC', dateFormat: 'YYYY-MM-DD', contentLanguage: 'en' });
    const settings = await createSettingsClient(api).getSettings('org-1');
    expect(calls).toEqual([{ method: 'GET', path: '/organizations/org-1/settings' }]);
    expect(settings.timeZone).toBe('UTC');
  });

  it('saves settings with PUT and the full body', async () => {
    const { api, calls } = recordingApi();
    const value = { timeZone: 'Europe/London', dateFormat: 'DD/MM/YYYY' as const, contentLanguage: 'en' };
    await createSettingsClient(api).saveSettings('org-1', value);
    expect(calls).toEqual([{ method: 'PUT', path: '/organizations/org-1/settings', body: value }]);
  });

  it('unwraps the data request list', async () => {
    const { api, calls } = recordingApi({ requests: [{ requestId: 'r1', kind: 'export', status: 'pending', createdAt: 't' }] });
    const requests = await createSettingsClient(api).listDataRequests('org-1');
    expect(calls).toEqual([{ method: 'GET', path: '/organizations/org-1/data-requests' }]);
    expect(requests).toHaveLength(1);
  });

  it('creates a data request with the kind only', async () => {
    const { api, calls } = recordingApi({ requestId: 'r1' });
    await createSettingsClient(api).createDataRequest('org-1', 'deletion');
    expect(calls).toEqual([{ method: 'POST', path: '/organizations/org-1/data-requests', body: { kind: 'deletion' } }]);
  });

  it('revokes a member sessions and returns the count', async () => {
    const { api, calls } = recordingApi({ revoked: 2 });
    const revoked = await createSettingsClient(api).revokeMemberSessions('org-1', 'user-9');
    expect(calls).toEqual([
      { method: 'POST', path: '/organizations/org-1/members/user-9/sessions/revoke', body: undefined },
    ]);
    expect(revoked).toBe(2);
  });

  it('encodes path segments', async () => {
    const { api, calls } = recordingApi({ revoked: 0 });
    await createSettingsClient(api).revokeMemberSessions('a/b', 'c/d');
    expect(calls[0]?.path).toBe('/organizations/a%2Fb/members/c%2Fd/sessions/revoke');
  });
});

describe('settingsErrorMessage', () => {
  it('explains a forbidden write without echoing upstream text', () => {
    const message = settingsErrorMessage(new ApiError(403, 'forbidden', 'raw upstream', 'req-1'));
    expect(message).toBe('You do not have permission to change these settings.');
  });

  it('does not echo upstream message text for server errors', () => {
    expect(settingsErrorMessage(new ApiError(500, 'internal', 'secret detail', 'req-2'))).not.toContain('secret');
  });

  it('falls back for non-API errors', () => {
    expect(settingsErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
