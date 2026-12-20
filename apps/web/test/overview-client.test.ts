import { describe, expect, it } from 'vitest';
import { createOverviewClient } from '../src/overview/overview-client';
import { overviewErrorMessage } from '../src/overview/overview-state';
import { ApiError, type ApiClient } from '../src/lib/api-client';

function recordingApi(response: unknown) {
  const paths: string[] = [];
  const api: ApiClient = {
    get: async <T>(path: string) => {
      paths.push(path);
      return response as T;
    },
    post: async <T>() => response as T,
    put: async <T>() => response as T,
    patch: async <T>() => response as T,
  };
  return { api, paths };
}

describe('overview client', () => {
  it('requests the overview for the given organization', async () => {
    const { api, paths } = recordingApi({ campaigns: {}, assets: {}, unreadNotifications: 0 });
    await createOverviewClient(api).getOverview('org-1');
    expect(paths).toEqual(['/organizations/org-1/overview']);
  });

  it('encodes the organization id in the path', async () => {
    const { api, paths } = recordingApi({});
    await createOverviewClient(api).getOverview('a/b');
    expect(paths).toEqual(['/organizations/a%2Fb/overview']);
  });

  it('unwraps the organizations list', async () => {
    const { api, paths } = recordingApi({ organizations: [{ id: 'o1', slug: 's', name: 'N' }] });
    const orgs = await createOverviewClient(api).listOrganizations();
    expect(paths).toEqual(['/organizations']);
    expect(orgs).toEqual([{ id: 'o1', slug: 's', name: 'N' }]);
  });
});

describe('overviewErrorMessage', () => {
  it('explains that non-agency viewers are not allowed', () => {
    expect(overviewErrorMessage(new ApiError(404, 'not_found', 'raw upstream text', 'req-1'))).toBe(
      'The executive overview is available to agency team members only.',
    );
  });

  it('does not echo upstream message text', () => {
    expect(overviewErrorMessage(new ApiError(500, 'internal', 'secret detail', 'req-2'))).not.toContain('secret');
  });

  it('falls back for non-API errors', () => {
    expect(overviewErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
