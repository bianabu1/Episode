# ADR 0024: Application shells and surface boundaries

## Status

Accepted under delegation (owner approved proceeding with recommended defaults).

## Context

EP-0301 needs a shared workspace shell for the customer, studio administration, client, and platform administration surfaces. The web app cannot read the signed-in user, organizations, or roles yet, because there is no web-to-API session lookup.

## Decision

- Surfaces keep the existing route-group names (`customer`, `studio-admin`, `platform-admin`). The new client surface is the `(client)` group at URL `/client`. Route-group names do not add URL segments.
- One `WorkspaceShell` component renders the sidebar, top bar, organization switcher, notifications button, account menu, and breadcrumbs. Each surface layout supplies only its surface name and navigation.
- The organization switcher asks before discarding unsaved changes (`confirmDiscard`). It uses a placeholder organization list until the API exposes the signed-in user's organizations.
- `proxy.ts` guards `/client` with the same cookie-presence check as `/admin` and `/platform`. It does not validate sessions.
- `/access-denied` renders a reusable `AccessDenied` component. Nothing redirects there yet, because the web app cannot evaluate roles.
- Unknown routes render a global not-found page.

## Consequences

- Role-based access-denied decisions are not enforced in the web app. Server-side refusal belongs to the API (blueprint EP-0313) and is required before any surface shows protected data.
- The organization list and account menu are placeholders. Replace them when the session lookup exists.
