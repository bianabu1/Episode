// Tenant-scoped cache and vector index for agent context (EP-0506). Every entry is stored under the organization that wrote it,
// and every read names the organization it is for. There is no read without an organization, so a key from one tenant can never
// return another tenant's value. The embedder is a port: no real provider is called here.

export class TenantCache<V> {
  private readonly entries = new Map<string, V>();

  set(orgId: string, key: string, value: V): void {
    this.entries.set(scoped(orgId, key), value);
  }

  get(orgId: string, key: string): V | undefined {
    return this.entries.get(scoped(orgId, key));
  }
}

export interface Embedder {
  embed(text: string): Promise<number[]>;
}

export interface IndexedItem {
  id: string;
  text: string;
}

export class TenantVectorIndex {
  private readonly rows = new Map<string, Array<{ item: IndexedItem; vector: number[] }>>();

  constructor(private readonly embedder: Embedder) {}

  async add(orgId: string, item: IndexedItem): Promise<void> {
    const vector = await this.embedder.embed(item.text);
    const list = this.rows.get(orgId) ?? [];
    list.push({ item, vector });
    this.rows.set(orgId, list);
  }

  // Returns the closest items in this organization only. Other organizations' items are never compared.
  async search(orgId: string, query: string, limit: number): Promise<IndexedItem[]> {
    const list = this.rows.get(orgId) ?? [];
    const q = await this.embedder.embed(query);
    return list
      .map((row) => ({ item: row.item, score: cosine(q, row.vector) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((row) => row.item);
  }
}

function scoped(orgId: string, key: string): string {
  if (!orgId) throw new Error('an organization is required');
  return `${orgId}\u0000${key}`;
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}
