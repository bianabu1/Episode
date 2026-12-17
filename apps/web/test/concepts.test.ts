import { describe, expect, it } from 'vitest';
import { CONCEPTS } from '../src/components/concepts.ts';

describe('concept catalogue', () => {
  it('gives every concept exactly one owner component', () => {
    for (const concept of CONCEPTS) {
      expect(concept.owner.trim().length, concept.concept).toBeGreaterThan(0);
    }
  });

  it('does not let two concepts share one owner component', () => {
    const owners = CONCEPTS.map((concept) => concept.owner);
    expect(new Set(owners).size).toBe(owners.length);
  });
});
