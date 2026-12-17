'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ChangeEvent, type ReactNode } from 'react';
import { breadcrumbsFor, confirmDiscard, SURFACE_NAV, type Surface } from './nav';

export interface OrgOption {
  id: string;
  name: string;
}

export interface WorkspaceShellProps {
  surface: Surface;
  organizations: readonly OrgOption[];
  currentOrgId: string;
  hasUnsavedChanges?: boolean;
  children: ReactNode;
}

export function WorkspaceShell({
  surface,
  organizations,
  currentOrgId,
  hasUnsavedChanges = false,
  children,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { title, nav } = SURFACE_NAV[surface];
  const crumbs = breadcrumbsFor(pathname);

  const switchOrganization = (event: ChangeEvent<HTMLSelectElement>) => {
    const target = event.target;
    if (!confirmDiscard(hasUnsavedChanges, (message) => window.confirm(message))) {
      target.value = currentOrgId;
      return;
    }
    // Organization switching is wired to the API in a later task; the selection is local for now.
  };

  return (
    <div data-surface={surface} className="ep-shell">
      <aside className="ep-shell__sidebar" data-collapsed={collapsed}>
        <button type="button" onClick={() => setCollapsed((value) => !value)} aria-expanded={!collapsed}>
          {collapsed ? 'Expand menu' : 'Collapse menu'}
        </button>
        {!collapsed && (
          <nav aria-label={title}>
            <ul>
              {nav.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </aside>

      <div className="ep-shell__main">
        <header className="ep-shell__topbar">
          <label>
            Organization{' '}
            <select value={currentOrgId} onChange={switchOrganization}>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" aria-label="Notifications">
            Notifications
          </button>
          <div className="ep-shell__account">
            <button type="button" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
              Account
            </button>
            {menuOpen && (
              <ul role="menu">
                <li role="menuitem">Profile</li>
                <li role="menuitem">Sign out</li>
              </ul>
            )}
          </div>
        </header>

        <nav aria-label="Breadcrumb">
          <ol>
            {crumbs.map((crumb) => (
              <li key={crumb.href}>
                <Link href={crumb.href}>{crumb.label}</Link>
              </li>
            ))}
          </ol>
        </nav>

        <main className="ep-shell__content">{children}</main>
      </div>
    </div>
  );
}
