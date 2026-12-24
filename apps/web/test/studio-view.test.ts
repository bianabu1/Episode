import { describe, expect, it } from 'vitest';
import { buildStudioView, type StudioType } from '../src/studio/studio-view';

// EP-0603: the Studio offers only verified types with the flag on, and explains when none are verified.

const types: StudioType[] = [
  { id: 'a', label: 'Verified and flagged', pathVerified: true },
  { id: 'b', label: 'Verified, flag off', pathVerified: true },
  { id: 'c', label: 'Flagged, not verified', pathVerified: false },
];

describe('Creative Studio view (EP-0603)', () => {
  it('offers only verified types whose flag is on', () => {
    const view = buildStudioView(types, new Set(['a', 'c']));
    expect(view.offered).toEqual([{ id: 'a', label: 'Verified and flagged' }]);
    expect(view.emptyMessage).toBeNull();
  });

  it('explains that nothing is verified yet, rather than showing an empty list', () => {
    const view = buildStudioView(types.map((t) => ({ ...t, pathVerified: false })), new Set(['a', 'b', 'c']));
    expect(view.offered).toEqual([]);
    expect(view.emptyMessage).toMatch(/No content types are verified/);
  });
});
