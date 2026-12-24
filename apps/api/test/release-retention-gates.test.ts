import { describe, expect, it } from 'vitest';
import { minimise, retainMail, type MailRecord } from '../src/notifications/mail-retention.ts';
import { creativeReleaseBlockers } from '../src/release/creative-gates.ts';
import { guideReleaseBlockers } from '../src/release/guide-gates.ts';

// EP-1116: mail expires per category, and a deletion request removes a subject's mail at once.
// EP-1208: a creative release is blocked by a failed asset, a missing human approval, or an open consistency finding.
// EP-1113: the guide release is blocked by a failing case, a changed manifest, or a suite run older than the last change.

const now = new Date('2026-06-01T00:00:00Z');
const mail = (overrides: Partial<MailRecord>): MailRecord => ({ id: 'm', category: 'transactional', recipientId: 'u1', sentAt: now, keepBody: true, ...overrides });

describe('mail retention and privacy (EP-1116)', () => {
  it('removes mail past its category period, and keeps mail within it', () => {
    const result = retainMail(
      [
        mail({ id: 'recent', sentAt: new Date('2026-05-01T00:00:00Z') }),
        mail({ id: 'old-marketing', category: 'marketing', sentAt: new Date('2026-04-01T00:00:00Z') }),
      ],
      now,
      new Set(),
    );
    expect(result.kept.map((r) => r.id)).toEqual(['recent']);
    expect(result.removed).toEqual([{ id: 'old-marketing', reason: 'expired' }]);
  });

  it('removes a subject\'s mail at once when they ask, whatever the period', () => {
    const result = retainMail([mail({ id: 'fresh', recipientId: 'u9', sentAt: now })], now, new Set(['u9']));
    expect(result).toEqual({ kept: [], removed: [{ id: 'fresh', reason: 'subject_deleted' }] });
  });

  it('keeps a message body only for support mail that needs it', () => {
    expect(minimise(mail({ category: 'marketing', keepBody: true })).keepBody).toBe(false);
    expect(minimise(mail({ category: 'support', keepBody: true })).keepBody).toBe(true);
  });
});

describe('creative release gates (EP-1208)', () => {
  const approved = { assetId: 'a1', version: 'v2', qualityPassed: true, humanApproved: true, agentOnly: false };

  it('allows a release only when every asset passed and was approved by a person, with no open finding', () => {
    expect(creativeReleaseBlockers({ assets: [approved], findings: [{ assetId: 'a1', resolved: true, description: 'logo spacing' }] })).toEqual([]);
  });

  it('blocks a failed asset, an agent-only decision, and an open consistency finding', () => {
    const blockers = creativeReleaseBlockers({
      assets: [{ ...approved, qualityPassed: false }, { ...approved, assetId: 'a2', humanApproved: false, agentOnly: true }],
      findings: [{ assetId: 'a1', resolved: false, description: 'headline font differs from the Brand Style Pack' }],
    });
    expect(blockers).toEqual([
      'a1 v2 did not pass quality',
      'a2 v2 has no human approval',
      'a1: headline font differs from the Brand Style Pack',
    ]);
  });
});

describe('guide release gates (EP-1113)', () => {
  const base = {
    suitePassed: 16,
    suiteTotal: 16,
    testedManifestHash: 'h1',
    currentManifestHash: 'h1',
    suiteRunAt: new Date('2026-06-02T00:00:00Z'),
    manifestChangedAt: null,
  };

  it('is releasable when the full suite passes on the manifest in force', () => {
    expect(guideReleaseBlockers(base)).toEqual([]);
  });

  it('blocks a failing case, a manifest change after testing, and a suite run older than the last change', () => {
    expect(guideReleaseBlockers({ ...base, suitePassed: 15 })).toEqual(['1 guide evaluation case(s) fail']);
    expect(guideReleaseBlockers({ ...base, currentManifestHash: 'h2' })).toEqual(['the permission manifest changed after the suite last ran']);
    expect(guideReleaseBlockers({ ...base, manifestChangedAt: new Date('2026-06-03T00:00:00Z') })).toEqual([
      'the manifest changed after the suite run; run the suite again',
    ]);
  });
});
