import { describe, expect, it, vi } from 'vitest';
import { breadcrumbsFor, confirmDiscard, DISCARD_WARNING } from '../src/shell/nav.ts';

describe('shell navigation', () => {
  it('builds breadcrumbs from the path with readable labels', () => {
    expect(breadcrumbsFor('/admin/brand-brain')).toEqual([
      { label: 'Home', href: '/' },
      { label: 'Admin', href: '/admin' },
      { label: 'Brand brain', href: '/admin/brand-brain' },
    ]);
  });

  it('asks before discarding unsaved changes and proceeds only when confirmed', () => {
    const confirm = vi.fn(() => false);
    expect(confirmDiscard(true, confirm)).toBe(false);
    expect(confirm).toHaveBeenCalledWith(DISCARD_WARNING);
  });

  it('switches without asking when nothing is unsaved', () => {
    const confirm = vi.fn(() => false);
    expect(confirmDiscard(false, confirm)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });
});
