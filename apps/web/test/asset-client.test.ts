import { describe, expect, it } from 'vitest';
import { createAssetClient } from '../src/assets/asset-client';
import { assetErrorMessage, buildMetadata, fileProblem, sha256Hex } from '../src/assets/asset-state';
import type { AssetTypeField } from '../src/assets/asset-types';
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

describe('asset client', () => {
  it('encodes the list filters and unwraps the assets array', async () => {
    const { api, calls } = recordingApi({ assets: [{ assetId: 'a1' }] });
    const assets = await createAssetClient(api).list('org 1', { assetType: 'photo', tag: 'spring', query: 'logo' });
    expect(calls[0]).toEqual({
      method: 'GET',
      path: '/organizations/org%201/assets?type=photo&tag=spring&q=logo',
    });
    expect(assets).toEqual([{ assetId: 'a1' }]);
  });

  it('queries duplicates by hash and unwraps the matches', async () => {
    const { api, calls } = recordingApi({ matches: [] });
    await createAssetClient(api).duplicates('org1', 'abc123');
    expect(calls[0]).toEqual({ method: 'GET', path: '/organizations/org1/assets/duplicates?sha256=abc123' });
  });

  it('archives an asset through its archive route', async () => {
    const { api, calls } = recordingApi({ ok: true });
    await createAssetClient(api).archive('org1', 'asset 9');
    expect(calls[0]).toEqual({ method: 'POST', path: '/organizations/org1/assets/asset%209/archive', body: {} });
  });
});

describe('asset state', () => {
  it('computes the SHA-256 digest of the bytes', async () => {
    const bytes = new TextEncoder().encode('abc').buffer as ArrayBuffer;
    expect(await sha256Hex(bytes)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('rejects empty and oversized files before upload', () => {
    expect(fileProblem({ size: 0 })).toMatch(/empty/);
    expect(fileProblem({ size: 25 * 1024 * 1024 + 1 })).toMatch(/larger than 25 MB/);
    expect(fileProblem({ size: 1024 })).toBeNull();
  });

  it('reports a missing required field and a non-numeric number', () => {
    const fields: AssetTypeField[] = [
      { key: 'credit', label: 'Credit', type: 'text', required: true },
      { key: 'width', label: 'Width', type: 'number', required: false },
    ];
    expect(buildMetadata(fields, { credit: ' ' })).toEqual({ error: 'Credit is required.' });
    expect(buildMetadata(fields, { credit: 'Jo', width: 'wide' })).toEqual({ error: 'Width must be a number.' });
    expect(buildMetadata(fields, { credit: 'Jo', width: '640' })).toEqual({ metadata: { credit: 'Jo', width: 640 } });
  });

  it('maps an oversized upload to the size message and hides unknown server text', () => {
    expect(assetErrorMessage(new ApiError(413, 'payload_too_large', 'raw upstream', 'r1'))).toMatch(/25 MB/);
    const unknown = assetErrorMessage(new ApiError(500, 'internal', 'stack trace here', 'r2'));
    expect(unknown).not.toContain('stack trace');
  });
});
