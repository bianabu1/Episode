import { t } from '../i18n/glossary.ts';

export type Surface = 'customer' | 'studio-admin' | 'client' | 'platform-admin';

export interface NavItem {
  label: string;
  href: string;
}

export interface Crumb {
  label: string;
  href: string;
}

export const SURFACE_NAV: Record<Surface, { title: string; nav: readonly NavItem[] }> = {
  customer: {
    title: t('surface.customer.title'),
    nav: [
      { label: t('nav.overview'), href: '/' },
      { label: t('nav.settings'), href: '/settings' },
    ],
  },
  'studio-admin': {
    title: t('surface.studio-admin.title'),
    nav: [{ label: t('nav.overview'), href: '/admin' }],
  },
  client: {
    title: t('surface.client.title'),
    nav: [{ label: t('nav.overview'), href: '/client' }],
  },
  'platform-admin': {
    title: t('surface.platform-admin.title'),
    nav: [{ label: t('nav.overview'), href: '/platform' }],
  },
};

export const DISCARD_WARNING = t('discard.unsaved');

export function confirmDiscard(
  hasUnsavedChanges: boolean,
  confirm: (message: string) => boolean,
): boolean {
  return !hasUnsavedChanges || confirm(DISCARD_WARNING);
}

export function breadcrumbsFor(pathname: string): Crumb[] {
  const segments = pathname.split('/').filter(Boolean);
  const crumbs: Crumb[] = [{ label: t('crumb.home'), href: '/' }];
  segments.forEach((segment, index) => {
    crumbs.push({
      label: segment.replace(/-/g, ' ').replace(/^./, (first) => first.toUpperCase()),
      href: `/${segments.slice(0, index + 1).join('/')}`,
    });
  });
  return crumbs;
}
