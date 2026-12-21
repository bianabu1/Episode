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

// Content moderation (EP-0322). A version only becomes usable when the moderator approves it;
// a rejection blocks the upload before any bytes are stored. No moderation provider is verified
// yet (see ADR 0049), so none is wired by default.
export type ModerationVerdict = 'approved' | 'rejected';

export interface AssetModerator {
  review(bytes: Buffer, contentType: string): Promise<ModerationVerdict>;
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
