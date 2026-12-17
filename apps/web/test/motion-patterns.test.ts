import { describe, expect, it } from 'vitest';
import {
  AUTOPLAY_PAUSE_THRESHOLD_MS,
  MOTION_PATTERNS,
} from '../src/motion/patterns.ts';

describe('motion patterns', () => {
  it('documents a reduced-motion behavior for every pattern', () => {
    for (const pattern of MOTION_PATTERNS) {
      expect(pattern.reducedMotion.trim().length, pattern.id).toBeGreaterThan(0);
    }
  });

  it('makes any autoplay longer than the threshold pausable', () => {
    for (const pattern of MOTION_PATTERNS) {
      if (pattern.autoStartMs !== null && pattern.autoStartMs > AUTOPLAY_PAUSE_THRESHOLD_MS) {
        expect(pattern.pausable, pattern.id).toBe(true);
      }
    }
  });
});
