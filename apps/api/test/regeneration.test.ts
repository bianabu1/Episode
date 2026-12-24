import { describe, expect, it } from 'vitest';
import { planRegeneration } from '../src/creative/regeneration.ts';

// EP-0614: regeneration is capped, the reason is recorded, and an untried provider is suggested first.

const findings = [
  { layer: 'agent' as const, check: 'brandFit', severity: 'warn' as const, detail: 'off brand' },
  { layer: 'agent' as const, check: 'brandFit', severity: 'warn' as const, detail: 'off brand again' },
  { layer: 'agent' as const, check: 'motionSmoothness', severity: 'warn' as const, detail: 'stutters' },
];

describe('regeneration policy (EP-0614)', () => {
  it('stops at the cap, so regeneration is never unbounded', () => {
    expect(planRegeneration({ attemptsUsed: 3, maxAttempts: 3, providersTried: [], candidateProviders: ['a'], findings })).toEqual({
      action: 'stop',
      reason: 'regeneration cap of 3 reached',
    });
  });

  it('records the distinct findings that caused the regeneration', () => {
    const plan = planRegeneration({ attemptsUsed: 1, maxAttempts: 3, providersTried: ['a'], candidateProviders: ['a'], findings });
    expect(plan).toEqual({ action: 'regenerate', suggestedProvider: null, reason: 'regenerating after: brandFit, motionSmoothness' });
  });

  it('suggests the first provider not yet tried, in preference order', () => {
    const plan = planRegeneration({ attemptsUsed: 1, maxAttempts: 3, providersTried: ['a'], candidateProviders: ['a', 'b', 'c'], findings });
    expect(plan).toMatchObject({ action: 'regenerate', suggestedProvider: 'b' });
  });
});
