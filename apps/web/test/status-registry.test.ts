import { describe, expect, it } from 'vitest';
import { BADGE_TONES, STATUS_REGISTRY, type StatusKey } from '../src/status/registry.ts';

describe('status registry', () => {
  const entries = Object.entries(STATUS_REGISTRY) as [StatusKey, { label: string; tone: string }][];

  it('gives every status a non-empty label', () => {
    for (const [key, entry] of entries) {
      expect(typeof entry.label === 'string' && entry.label.trim().length > 0, key).toBe(true);
    }
  });

  it('gives every status a tone from the allowed badge tones', () => {
    for (const [key, entry] of entries) {
      expect(BADGE_TONES, key).toContain(entry.tone);
    }
  });
});

