import { describe, expect, it } from 'vitest';
import { type InternalScene, reliableEta, toCustomerScene } from '../src/creative/customer-view.ts';

// EP-0615: the customer view never exposes credentials, costs, routing weights or internal codes, and an ETA
// appears only when the history supports it.

const stable = [100, 105, 98, 102, 101];
const scene = (overrides: Partial<InternalScene> = {}): InternalScene => ({
  id: 'scene-1',
  name: 'Opening shot',
  status: 'generating',
  progress: 0.5,
  providerId: 'secret-provider-x',
  costUsdCents: 240,
  creditsConsumed: 12,
  routingWeight: 0.73,
  recentDurationsSeconds: stable,
  failureCode: null,
  regenerationOptions: [],
  ...overrides,
});

describe('customer production view (EP-0615)', () => {
  it('exposes no provider, cost, routing or internal-code detail, even on a failed scene', () => {
    const view = toCustomerScene(
      scene({ status: 'failed', failureCode: 'rate_limited', regenerationOptions: ['regenerate', 'regenerate_with_alternative_provider'] }),
      { showProviderNames: false },
    );
    const text = JSON.stringify(view);
    for (const hidden of ['secret-provider-x', '240', '0.73', 'routingWeight', 'costUsdCents', 'rate_limited', 'providerName']) {
      expect(text).not.toContain(hidden);
    }
    expect(view.notice).toBe('Our generation service is busy. We will retry automatically.');
    expect(view.regenerationOptions).toEqual(['Regenerate this scene', 'Regenerate with another option']);
  });

  it('shows the provider name only when the owner enables it', () => {
    expect(toCustomerScene(scene(), { showProviderNames: true }).providerName).toBe('secret-provider-x');
    expect(toCustomerScene(scene(), { showProviderNames: false }).providerName).toBeUndefined();
  });

  it('withholds the ETA when there is too little history or the runs vary too much', () => {
    expect(reliableEta([100, 110], 0)).toEqual({ available: false });
    expect(reliableEta([60, 100, 90, 120, 70], 0)).toEqual({ available: false });
    expect(toCustomerScene(scene({ recentDurationsSeconds: [60, 100, 90, 120, 70] }), { showProviderNames: false }).eta).toEqual({ available: false });
  });

  it('gives the remaining time from the mean when the history is stable', () => {
    // Mean of the stable runs is 101.2, so half done leaves 50.6 seconds, rounded up.
    expect(reliableEta(stable, 0.5)).toEqual({ available: true, seconds: 51 });
  });

  it('maps internal states to customer wording and clamps progress', () => {
    const view = toCustomerScene(scene({ status: 'human_review', progress: 1.4 }), { showProviderNames: false });
    expect(view).toMatchObject({ status: 'Awaiting review', progressPercent: 100, eta: { available: false }, notice: null });
  });
});
