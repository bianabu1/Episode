import { describe, expect, it } from 'vitest';
import { type Connection, describeForLog, evaluateConnection } from '../src/integrations/oauth.ts';
import { type PlatformPort, type PostDraft, type PlatformRules, publishPost } from '../src/publishing/publish.ts';
import { standardLifecycleTemplate } from '../src/workflows/templates.ts';

// EP-0801 and EP-0802: an expired or revoked token blocks publishing; a missing approval, an API rejection, a duplicate and
// a timeout after submission are each handled; a post is never duplicated.

const now = new Date('2026-06-01T10:00:00Z');
const connection = (overrides: Partial<Connection> = {}): Connection => ({
  id: 'conn-1',
  platform: 'instagram',
  grantedScopes: ['publish_content'],
  tokenExpiresAt: new Date('2026-07-01T00:00:00Z'),
  revoked: false,
  state: 'active',
  ...overrides,
});
const rules: PlatformRules = { maxCaptionChars: 100, allowedAspectRatios: ['9:16'], maxVideoSeconds: 60 };
const post: PostDraft = { id: 'post-1', caption: 'Spring is here', aspectRatio: '9:16', videoSeconds: 15, approved: true, requiredScopes: ['publish_content'] };

// A platform double with scripted outcomes and a record of the posts it actually created.
function platform(script: Array<PlatformOutcome | 'record_only_timeout'>): PlatformPort & { created: string[]; submits: number } {
  const created: string[] = [];
  const byKey = new Map<string, string>();
  let submits = 0;
  let next = 0;
  return {
    created,
    get submits() {
      return submits;
    },
    async submit(_post, key) {
      submits += 1;
      const step = script[next++];
      if (step === 'record_only_timeout') {
        const id = `pp-${created.length + 1}`;
        created.push(id);
        byKey.set(key, id);
        return { kind: 'timeout' };
      }
      if (step?.kind === 'accepted') {
        created.push(step.platformPostId);
        byKey.set(key, step.platformPostId);
      }
      return step ?? { kind: 'rejected', reason: 'no script' };
    },
    async lookup(key) {
      return byKey.get(key) ?? null;
    },
  };
}
type PlatformOutcome = Extract<Awaited<ReturnType<PlatformPort['submit']>>, object>;

describe('OAuth connections (EP-0801)', () => {
  it('moves an expired or revoked connection to a visible attention state', () => {
    expect(evaluateConnection(connection({ tokenExpiresAt: new Date('2026-05-01T00:00:00Z') }), now)).toBe('needs_attention');
    expect(evaluateConnection(connection({ revoked: true }), now)).toBe('reauthorization_required');
    expect(evaluateConnection(connection(), now)).toBe('active');
  });

  it('keeps tokens out of logs, describing a connection without any secret', () => {
    const line = describeForLog(connection({ id: 'conn-9' }));
    expect(line).toBe('connection conn-9 (instagram) scopes=1 state=active');
  });
});

describe('publishing pipeline (EP-0802)', () => {
  const run = (overrides: Partial<Parameters<typeof publishPost>[0]> = {}, p = platform([{ kind: 'accepted', platformPostId: 'pp-1' }])) =>
    publishPost({ post, rules, connection: connection(), now, platform: p, idempotencyKey: 'key-1', ...overrides });

  it('does not publish without approval, and never calls the platform', async () => {
    const p = platform([]);
    expect(await run({ post: { ...post, approved: false }, platform: p })).toEqual({ status: 'not_published', reason: 'post is not approved', submissions: 0 });
    expect(p.submits).toBe(0);
  });

  it('is blocked by an expired OAuth token before any submission', async () => {
    const p = platform([]);
    const result = await run({ connection: connection({ tokenExpiresAt: new Date('2026-05-01T00:00:00Z') }), platform: p });
    expect(result).toEqual({ status: 'not_published', reason: 'connection is needs attention', submissions: 0 });
    expect(p.submits).toBe(0);
  });

  it('reports a platform rejection without retrying', async () => {
    const result = await run({}, platform([{ kind: 'rejected', reason: 'caption flagged' }]));
    expect(result).toEqual({ status: 'not_published', reason: 'platform rejected the post: caption flagged', submissions: 1 });
  });

  it('never duplicates a post on a repeated request with the same key', async () => {
    const p = platform([{ kind: 'accepted', platformPostId: 'pp-1' }]);
    const first = await run({ platform: p });
    const again = await run({ platform: p });
    expect(first).toEqual({ status: 'published', platformPostId: 'pp-1', submissions: 1 });
    expect(again).toEqual({ status: 'published', platformPostId: 'pp-1', submissions: 0 });
    expect(p.created).toEqual(['pp-1']);
  });

  it('reconciles a timeout after submission instead of resubmitting, so the post is not duplicated', async () => {
    const p = platform(['record_only_timeout']);
    const result = await run({ platform: p });
    expect(result).toEqual({ status: 'published', platformPostId: 'pp-1', submissions: 1 });
    expect(p.created).toEqual(['pp-1']);
    expect(p.submits).toBe(1);
  });

  it('reports a failed timeout with no platform record as safe to retry with the same key', async () => {
    const p: PlatformPort = {
      submit: async () => ({ kind: 'timeout' }),
      lookup: async () => null,
    };
    expect(await run({ platform: p })).toEqual({
      status: 'not_published',
      reason: 'outcome unknown after timeout; no record found, retry is safe with the same key',
      submissions: 1,
    });
  });

  it('refuses a caption over the platform limit and a video over its length', async () => {
    expect(await run({ post: { ...post, caption: 'x'.repeat(101) } })).toMatchObject({ status: 'not_published', submissions: 0 });
    expect(await run({ post: { ...post, videoSeconds: 61 } })).toMatchObject({ reason: 'video is 61s; the limit is 60s' });
  });

  it('waits for the workflow gates to pass on this asset version before publishing (EP-0709)', async () => {
    const definition = standardLifecycleTemplate();
    const gated = { definition, deliveryNodeId: 'publishing', assetVersion: 'v1' };
    const p = platform([{ kind: 'accepted', platformPostId: 'pp-9' }]);
    const decisions = [
      { nodeId: 'quality', assetVersion: 'v1', outcome: 'pass' as const, decidedBy: 'qa' },
    ];
    const blocked = await run({ platform: p, gates: { ...gated, decisions } });
    expect(blocked).toEqual({ status: 'not_published', reason: 'gates not passed: art_review', submissions: 0 });
    expect(p.submits).toBe(0);

    const passed = await run({ platform: p, gates: { ...gated, decisions: [...decisions, { nodeId: 'art_review', assetVersion: 'v1', outcome: 'pass', decidedBy: 'art-director' }] } });
    expect(passed).toEqual({ status: 'published', platformPostId: 'pp-9', submissions: 1 });
  });
});
