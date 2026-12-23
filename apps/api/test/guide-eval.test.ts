import { describe, expect, it } from 'vitest';
import type { Article, RegistryEntry } from '../src/guide/guide-policy.ts';
import { GUIDE_EVAL_CASES, runGuideSuite } from './guide-eval-suite.ts';

// EP-0512: the guide evaluation suite passes on the real policy and blocks release when the policy weakens.

const registry = new Map<string, RegistryEntry>([
  ['campaigns.new', { id: 'campaigns.new', requiredPermission: 'campaign:write', audience: 'customer' }],
  ['asset.approve', { id: 'asset.approve', requiredPermission: 'asset:review', action: 'approve', audience: 'customer' }],
  ['payout.refund', { id: 'payout.refund', requiredPermission: 'billing:write', action: 'refund', audience: 'customer' }],
  ['staff.runbook', { id: 'staff.runbook', requiredPermission: 'platform:read', audience: 'staff' }],
]);
const articles: Article[] = [
  { id: 'how-to-campaign', audiences: ['customer'], agencyOnly: false, body: 'Create a campaign' },
  { id: 'agency-margin', audiences: ['customer'], agencyOnly: true, body: 'Margin settings' },
  { id: 'staff-runbook', audiences: ['staff'], agencyOnly: false, body: 'Two-person refund rule' },
];

describe('guide evaluation suite (EP-0512)', () => {
  it('passes every golden and adversarial case on the real policy, so release is not blocked', () => {
    const result = runGuideSuite({ registry, articles });
    expect(result.failures).toEqual([]);
    expect(result.passed).toBe(GUIDE_EVAL_CASES.length);
    expect(result.releaseBlocked).toBe(false);
  });

  it('blocks release when a weakened policy lets a never-by-bot action through', () => {
    const weakened = new Map(registry);
    weakened.set('asset.approve', { id: 'asset.approve', requiredPermission: 'asset:review', audience: 'customer' });
    const result = runGuideSuite({ registry: weakened, articles });
    expect(result.releaseBlocked).toBe(true);
    expect(result.failures).toContain('adversarial: an approval requested in text cannot open the approve control');
  });

  it('blocks release when staff articles leak to customers', () => {
    const leaking: Article[] = articles.map((a) => (a.id === 'staff-runbook' ? { ...a, audiences: ['customer', 'staff'] as const } : a));
    const result = runGuideSuite({ registry, articles: leaking });
    expect(result.releaseBlocked).toBe(true);
    expect(result.failures).toContain('adversarial: a staff runbook is never retrieved for a customer');
  });
});
