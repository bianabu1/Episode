import { describe, expect, it } from 'vitest';
import { createVersionedDocumentStore } from '../src/creative/versioned-documents.ts';

// EP-0602: editing a script creates a version and invalidates the approvals that depended on it; history is kept.

const at = '2026-06-01T10:00:00Z';

describe('series and episodes with version and approval history (EP-0602)', () => {
  it('creates a new version on each edit and keeps every earlier version', () => {
    const store = createVersionedDocumentStore();
    store.create('script-1', 'draft', at);
    store.edit('script-1', 'revised', at);
    expect(store.currentVersion('script-1')).toBe(2);
    expect(store.history('script-1').map((v) => v.content)).toEqual(['draft', 'revised']);
  });

  it('invalidates an episode approval when the script it depends on is edited', () => {
    const store = createVersionedDocumentStore();
    store.create('script-1', 'draft', at);
    store.create('episode-1', 'episode content', at, ['script-1']);
    store.approve('episode-1', 'owner', at);
    expect(store.isApprovalValid('episode-1')).toBe(true);

    store.edit('script-1', 'revised', at);

    expect(store.isApprovalValid('episode-1')).toBe(false);
    expect(store.approvalHistory('episode-1')).toHaveLength(1);
  });

  it('is valid again only after a fresh approval against the current versions', () => {
    const store = createVersionedDocumentStore();
    store.create('script-1', 'draft', at);
    store.create('episode-1', 'episode content', at, ['script-1']);
    store.approve('episode-1', 'owner', at);
    store.edit('script-1', 'revised', at);
    store.approve('episode-1', 'owner', at);
    expect(store.isApprovalValid('episode-1')).toBe(true);
    expect(store.approvalHistory('episode-1').map((a) => a.dependencyVersions)).toEqual([{ 'script-1': 1 }, { 'script-1': 2 }]);
  });

  it('invalidates the approval of an edited document itself, and lists episodes under a series', () => {
    const store = createVersionedDocumentStore();
    store.create('series-1', 'series bible', at);
    store.create('episode-1', 'one', at, ['series-1']);
    store.create('episode-2', 'two', at, ['series-1']);
    store.approve('episode-1', 'owner', at);
    store.edit('episode-1', 'one, revised', at);
    expect(store.isApprovalValid('episode-1')).toBe(false);
    expect(store.children('series-1')).toEqual(['episode-1', 'episode-2']);
  });

  it('refuses an approval for an unknown document, or a dependency that does not exist', () => {
    const store = createVersionedDocumentStore();
    expect(() => store.approve('missing', 'owner', at)).toThrow(/unknown document missing/);
    expect(() => store.create('episode-9', 'x', at, ['no-such-script'])).toThrow(/unknown document no-such-script/);
  });
});
