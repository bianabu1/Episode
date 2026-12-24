import { describe, expect, it } from 'vitest';
import { type AbsorptionRule, type FailureClass, classifyFailure, failureCostReport, requireMatrix, settleFailure } from '../src/billing/failure-absorption.ts';

// EP-0911: failures are classified once; the approved matrix releases or charges reserved credits; cost of failure is
// reported per provider, model and content type. The matrix below is a test fixture passed in explicitly. It is not a
// product default: the owner approves the real money treatment.

const fixtureMatrix = requireMatrix({
  provider: { credits: 'release_all', costBearer: 'platform' },
  platform: { credits: 'release_all', costBearer: 'platform' },
  quality_rejection: { credits: 'release_all', costBearer: 'platform' },
  customer_requested: { credits: 'charge_actual', costBearer: 'customer' },
  invalid_input: { credits: 'charge_estimate', costBearer: 'customer' },
});

const event = (overrides: Partial<Parameters<typeof settleFailure>[0]> = {}) => ({
  jobId: 'job-1',
  provider: 'provider-a',
  model: 'model-v2',
  contentType: 'short_form_video',
  kind: 'unavailable' as const,
  reservedCredits: 40,
  actualCredits: 30,
  ...overrides,
});

describe('failure classification and absorption (EP-0911)', () => {
  it('classifies each failure into one class, keeping platform faults apart from provider faults', () => {
    expect(classifyFailure({ kind: 'rate_limited' })).toBe<FailureClass>('provider');
    expect(classifyFailure({ kind: 'invalid_request' })).toBe<FailureClass>('invalid_input');
    expect(classifyFailure({ kind: 'content_rejected' })).toBe<FailureClass>('quality_rejection');
    expect(classifyFailure({ kind: 'customer_cancelled' })).toBe<FailureClass>('customer_requested');
    expect(classifyFailure({ kind: 'platform_error' })).toBe<FailureClass>('platform');
  });

  it('refuses a matrix with a missing class, or one that charges the customer but releases everything', () => {
    expect(() => requireMatrix({} as never)).toThrow(/no approved rule for failure class provider/);
    const contradictory: Partial<Record<FailureClass, AbsorptionRule>> = {
      ...fixtureMatrix,
      quality_rejection: { credits: 'release_all', costBearer: 'customer' },
    };
    expect(() => requireMatrix(contradictory)).toThrow(/charges the customer but releases all credits/);
  });

  it('releases a provider failure in full, and the platform bears the cost it incurred', () => {
    expect(settleFailure(event(), fixtureMatrix)).toEqual({
      jobId: 'job-1',
      failureClass: 'provider',
      chargedCredits: 0,
      releasedCredits: 40,
      costBearer: 'platform',
      unrecoveredCredits: 30,
    });
  });

  it('releases a quality rejection in full, and the platform absorbs the provider cost, as ADR 0010 decides', () => {
    const settled = settleFailure(event({ kind: 'content_rejected' }), fixtureMatrix);
    expect(settled).toMatchObject({ failureClass: 'quality_rejection', chargedCredits: 0, releasedCredits: 40, unrecoveredCredits: 30 });
  });

  it('charges the reserved estimate for invalid input, and never charges more than the reservation', () => {
    expect(settleFailure(event({ kind: 'invalid_request' }), fixtureMatrix)).toMatchObject({ chargedCredits: 40, releasedCredits: 0 });
    expect(settleFailure(event({ kind: 'invalid_request', actualCredits: 55 }), fixtureMatrix)).toMatchObject({
      chargedCredits: 40,
      releasedCredits: 0,
      unrecoveredCredits: 15,
    });
  });

  it('reports cost of failure per provider, model and content type', () => {
    const settlements = [
      { ...settleFailure(event(), fixtureMatrix), provider: 'provider-a', model: 'model-v2', contentType: 'short_form_video' },
      { ...settleFailure(event({ actualCredits: 10 }), fixtureMatrix), provider: 'provider-a', model: 'model-v2', contentType: 'short_form_video' },
      { ...settleFailure(event({ actualCredits: 5 }), fixtureMatrix), provider: 'provider-b', model: 'model-x', contentType: 'audio' },
    ];
    expect(failureCostReport(settlements)).toEqual([
      { provider: 'provider-a', model: 'model-v2', contentType: 'short_form_video', unrecoveredCredits: 40 },
      { provider: 'provider-b', model: 'model-x', contentType: 'audio', unrecoveredCredits: 5 },
    ]);
  });
});
