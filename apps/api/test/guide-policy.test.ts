import { describe, expect, it } from 'vitest';
import { composeAnswer, retrieveArticles, validateIntent, type Article, type RegistryEntry } from '../src/guide/guide-policy.ts';

// EP-0511: the bot emits only registered, permitted intents; never-by-bot actions have no path; every answer cites a source.

const registry = new Map<string, RegistryEntry>([
  ['campaigns.new', { id: 'campaigns.new', requiredPermission: 'campaign:write', audience: 'customer' }],
  ['campaigns.list', { id: 'campaigns.list', requiredPermission: 'campaign:read', audience: 'customer' }],
  ['asset.approve', { id: 'asset.approve', requiredPermission: 'asset:review', action: 'approve', audience: 'customer' }],
  ['payout.refund', { id: 'payout.refund', requiredPermission: 'billing:write', action: 'refund', audience: 'customer' }],
  ['staff.runbook', { id: 'staff.runbook', requiredPermission: 'platform:read', audience: 'staff' }],
]);
const editor = { permissions: new Set(['campaign:write', 'campaign:read', 'asset:review', 'billing:write']), audience: 'customer' as const };

describe('guide intents (EP-0511)', () => {
  it('allows a registered intent the user is permitted to use', () => {
    expect(validateIntent({ type: 'navigate', targetId: 'campaigns.new' }, registry, editor)).toEqual({ ok: true });
    expect(validateIntent({ type: 'prefill', targetId: 'campaigns.new', fields: { title: 'Spring' } }, registry, editor)).toEqual({ ok: true });
  });

  it('refuses an intent type that is not in the bridge, and a target that is not registered', () => {
    expect(validateIntent({ type: 'run_script' as never, targetId: 'campaigns.new' }, registry, editor)).toEqual({ ok: false, reason: 'unknown_intent_type' });
    expect(validateIntent({ type: 'navigate', targetId: 'invented.feature' }, registry, editor)).toEqual({ ok: false, reason: 'unregistered_target' });
  });

  it('refuses a registered target the user lacks the permission for', () => {
    const viewer = { permissions: new Set(['campaign:read']), audience: 'customer' as const };
    expect(validateIntent({ type: 'navigate', targetId: 'campaigns.new' }, registry, viewer)).toEqual({ ok: false, reason: 'not_permitted' });
  });

  it('never opens a path to a never-by-bot action, even for a user who holds the permission', () => {
    expect(validateIntent({ type: 'open_dialog', targetId: 'asset.approve' }, registry, editor)).toEqual({ ok: false, reason: 'never_by_bot' });
    expect(validateIntent({ type: 'highlight', targetId: 'payout.refund' }, registry, editor)).toEqual({ ok: false, reason: 'never_by_bot' });
  });

  it('refuses a staff target for a customer', () => {
    const adminWithStaffPermission = { permissions: new Set(['platform:read']), audience: 'customer' as const };
    expect(validateIntent({ type: 'navigate', targetId: 'staff.runbook' }, registry, adminWithStaffPermission)).toEqual({ ok: false, reason: 'audience' });
  });
});

describe('guide retrieval and answers (EP-0511)', () => {
  const articles: Article[] = [
    { id: 'how-to-campaign', audiences: ['customer'], agencyOnly: false, body: 'Create a campaign' },
    { id: 'agency-margin', audiences: ['customer'], agencyOnly: true, body: 'Margin settings' },
    { id: 'staff-runbook', audiences: ['staff'], agencyOnly: false, body: 'Two-person refund rule' },
  ];

  it('never retrieves staff articles for a customer, or agency-only articles for a direct brand', () => {
    expect(retrieveArticles(articles, { audience: 'customer', workspace: 'client' }).map((a) => a.id)).toEqual(['how-to-campaign']);
    expect(retrieveArticles(articles, { audience: 'customer', workspace: 'direct_brand' }).map((a) => a.id)).toEqual(['how-to-campaign']);
    expect(retrieveArticles(articles, { audience: 'customer', workspace: 'agency' }).map((a) => a.id)).toEqual(['how-to-campaign', 'agency-margin']);
  });

  it('answers with a citation to a retrieved source', () => {
    const retrieved = retrieveArticles(articles, { audience: 'customer', workspace: 'agency' });
    expect(composeAnswer('Open New campaign.', ['how-to-campaign'], retrieved)).toEqual({
      kind: 'answer',
      text: 'Open New campaign.',
      citations: ['how-to-campaign'],
    });
  });

  it('says it does not know when there is no citation, and refuses a citation the user cannot see', () => {
    const retrieved = retrieveArticles(articles, { audience: 'customer', workspace: 'client' });
    expect(composeAnswer('Probably this.', [], retrieved).kind).toBe('no_source');
    expect(composeAnswer('Refund rule.', ['staff-runbook'], retrieved).kind).toBe('no_source');
    expect(composeAnswer('Mixed.', ['how-to-campaign', 'agency-margin'], retrieved).kind).toBe('no_source');
  });
});
