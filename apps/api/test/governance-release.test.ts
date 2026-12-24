import { describe, expect, it } from 'vitest';
import { type SubscriptionEvent, chargeKey, computeEntitlements, shouldCharge } from '../src/billing/subscriptions.ts';
import { type TaskProgress, displayedProgress } from '../src/governance/progress.ts';
import { createPromotionLedger } from '../src/release/promotion.ts';

// EP-0903: entitlements come from events alone and a repeated event changes nothing; EP-1105: no evidence, no verified
// status; EP-1202: production runs exactly the digest that staging verified, and a tag cannot stand in for a digest.

const digestA = `sha256:${'a'.repeat(64)}`;
const digestB = `sha256:${'b'.repeat(64)}`;

describe('subscriptions and entitlements (EP-0903)', () => {
  const events: SubscriptionEvent[] = [
    { type: 'trial_started', eventId: 'e1', plan: 'pro', days: 14, at: '2026-06-01' },
    { type: 'subscribed', eventId: 'e2', plan: 'pro', addOns: ['extra_seats'], at: '2026-06-15' },
    { type: 'add_on_added', eventId: 'e3', addOn: 'storage_50gb', at: '2026-06-20' },
    { type: 'add_on_removed', eventId: 'e4', addOn: 'extra_seats', at: '2026-07-01' },
  ];

  it('recomputes the same entitlements from the events alone, every time', () => {
    expect(computeEntitlements(events)).toEqual({ plan: 'pro', addOns: ['storage_50gb'], status: 'active' });
    expect(computeEntitlements([...events])).toEqual(computeEntitlements(events));
  });

  it('ignores a repeated event, so a repeated webhook changes nothing', () => {
    expect(computeEntitlements([...events, events[2]!])).toEqual(computeEntitlements(events));
  });

  it('charges a billing period once for a plan', () => {
    const charged = new Set([chargeKey('sub-1', '2026-07-01', 'pro')]);
    expect(shouldCharge(charged, chargeKey('sub-1', '2026-07-01', 'pro'))).toBe(false);
    expect(shouldCharge(charged, chargeKey('sub-1', '2026-08-01', 'pro'))).toBe(true);
  });
});

describe('evidence-based progress (EP-1105)', () => {
  const task = (overrides: Partial<TaskProgress> = {}): TaskProgress => ({
    taskId: 'EP-0001',
    estimatedPercent: 90,
    evidence: [],
    requiredEvidence: ['requirement', 'commit', 'build'],
    ...overrides,
  });

  it('never shows a task with no linked evidence as verified, even when an agent reports 100 percent', () => {
    const shown = displayedProgress(task({ estimatedPercent: 100 }));
    expect(shown).toEqual({ verified: false, verifiedPercent: 0, missing: ['requirement', 'commit', 'build'], estimatedPercent: 100 });
  });

  it('shows the verified share separately from the estimate, and counts only passed evidence', () => {
    const shown = displayedProgress(
      task({
        evidence: [
          { kind: 'requirement', ref: 'REQ-1', passed: true },
          { kind: 'commit', ref: 'abc123', passed: true },
          { kind: 'build', ref: 'run-9', passed: false },
        ],
      }),
    );
    expect(shown).toEqual({ verified: false, verifiedPercent: 67, missing: ['build'], estimatedPercent: 90 });
  });

  it('is verified only when every required kind of evidence has passed', () => {
    const shown = displayedProgress(
      task({
        evidence: [
          { kind: 'requirement', ref: 'REQ-1', passed: true },
          { kind: 'commit', ref: 'abc123', passed: true },
          { kind: 'build', ref: 'run-10', passed: true },
        ],
      }),
    );
    expect(shown).toEqual({ verified: true, percent: 100, missing: [] });
  });
});

describe('immutable artifact promotion (EP-1202)', () => {
  it('promotes the same digest through each environment, in order', () => {
    const ledger = createPromotionLedger();
    ledger.promote('development', digestA);
    ledger.promote('staging', digestA);
    ledger.promote('production', digestA);
    expect(ledger.verifyDeployment('production', digestA)).toBe(true);
  });

  it('refuses production a digest that staging did not verify, so the deployed image equals the tested one', () => {
    const ledger = createPromotionLedger();
    ledger.promote('development', digestA);
    ledger.promote('staging', digestA);
    expect(() => ledger.promote('production', digestB)).toThrow(/can only receive the digest already verified in staging/);
    expect(ledger.deployed('production')).toBeNull();
  });

  it('refuses a mutable tag where a digest is required', () => {
    expect(() => createPromotionLedger().promote('development', 'latest')).toThrow(/sha256 digest/);
  });
});
