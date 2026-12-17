export type Surface = 'customer' | 'studio-admin' | 'client' | 'platform-admin';

export interface NavItem {
  label: string;
  href: string;
}

export interface Crumb {
  label: string;
  href: string;
}

// Central interface wording. The interface language is fixed to English (blueprint Part 25.9).
export const SURFACE_NAV: Record<Surface, { title: string; nav: readonly NavItem[] }> = {
  customer: { title: 'Customer workspace', nav: [{ label: 'Overview', href: '/' }] },
  'studio-admin': { title: 'Studio administration', nav: [{ label: 'Overview', href: '/admin' }] },
  client: { title: 'Client workspace', nav: [{ label: 'Overview', href: '/client' }] },
  'platform-admin': { title: 'Platform administration', nav: [{ label: 'Overview', href: '/platform' }] },
};

export const DISCARD_WARNING =
  'You have unsaved changes. Switching organization will discard them. Continue?';

export function confirmDiscard(
  hasUnsavedChanges: boolean,
  confirm: (message: string) => boolean,
): boolean {
  return !hasUnsavedChanges || confirm(DISCARD_WARNING);
}

export function breadcrumbsFor(pathname: string): Crumb[] {
  const segments = pathname.split('/').filter(Boolean);
  const crumbs: Crumb[] = [{ label: 'Home', href: '/' }];
  segments.forEach((segment, index) => {
    crumbs.push({
      label: segment.replace(/-/g, ' ').replace(/^./, (first) => first.toUpperCase()),
      href: `/${segments.slice(0, index + 1).join('/')}`,
    });
  });
  return crumbs;
}
