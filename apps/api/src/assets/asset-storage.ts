// Ports for file bytes and malware scanning (EP-0307). The in-memory storage is
// for tests and local runs only: it loses files on restart. A durable adapter
// is chosen with the storage provider (EP-0111 / EP-0009).

export interface AssetStorage {
  put(key: string, bytes: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
}

export type ScanVerdict = 'clean' | 'infected';

export interface AssetScanner {
  scan(bytes: Buffer): Promise<ScanVerdict>;
}

export function createMemoryAssetStorage(): AssetStorage {
  const objects = new Map<string, Buffer>();
  return {
    async put(key, bytes) {
      objects.set(key, Buffer.from(bytes));
    },
    async get(key) {
      const bytes = objects.get(key);
      return bytes ? Buffer.from(bytes) : null;
    },
  };
}
