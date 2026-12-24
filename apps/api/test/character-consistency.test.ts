import { describe, expect, it } from 'vitest';
import { evaluateConsistency } from '../src/creative/character-consistency.ts';

// EP-0613: a candidate passes only when it is close to the approved references, and a score is never produced without references.
describe('character consistency evaluation (EP-0613)', () => {
  const refs = [
    [1, 0, 0],
    [0.9, 0.1, 0],
  ];

  it('passes a candidate close to the references and fails one that drifts away', () => {
    expect(evaluateConsistency([1, 0.05, 0], refs, 0.9)).toMatchObject({ ok: true, passed: true });
    expect(evaluateConsistency([0, 1, 0], refs, 0.9)).toMatchObject({ ok: true, passed: false });
  });

  it('refuses to score with no references, mismatched sizes, or a threshold outside (0, 1]', () => {
    expect(evaluateConsistency([1, 0, 0], [], 0.9)).toEqual({ ok: false, reason: 'no_references' });
    expect(evaluateConsistency([1, 0], refs, 0.9)).toEqual({ ok: false, reason: 'dimension_mismatch' });
    expect(evaluateConsistency([1, 0, 0], refs, 0)).toEqual({ ok: false, reason: 'bad_threshold' });
  });
});
