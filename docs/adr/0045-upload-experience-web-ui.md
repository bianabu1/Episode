# ADR 0045: Upload Experience Web UI

## Status

Accepted. These are recommended defaults. The owner has not yet confirmed them.

## Context

EP-0318 (build guide line 1223) needs a usable upload experience. ADR 0044 covers the server contract: duplicate warning, replace as a new version, and archive. The web app must call that contract through the `/api` proxy, which only forwards allowlisted paths.

## Decision

- **Web UI lives in `apps/web/src/assets/`.** It follows the campaign module layout: a typed client (`asset-client.ts`), pure state helpers (`asset-state.ts`), types (`asset-types.ts`), and the panel (`AssetsPanel.tsx`). It is served at `/assets`.
- **Proxy allowlist covers only the upload paths.** `apps/web/src/lib/api-proxy.ts` allows asset types, asset list and create, duplicates, add version, and archive. Relationships and version content stay refused.
- **Duplicate check runs in the browser and never blocks.** The client computes SHA-256 with `crypto.subtle` and queries `/duplicates`. A match shows a warning, and the user can still upload.
- **Files are sent as base64 JSON.** Each file goes through the same single-file endpoint, so each file can be retried alone. The client rejects files over 25 MiB before reading them. Uploads run one at a time.
- **Preview is metadata only.** The panel shows title, type, rights status, tags, and metadata fields. It does not show file bytes.
- **Archive replaces delete.** The UI only offers archive, matching ADR 0044.

## Deferred

- **Binary preview is a gap.** The `/api` proxy reads response bodies with `upstream.text()` and forces `content-type`. That corrupts binary downloads and previews. Binary preview needs a streaming proxy path that passes the upstream body and headers through. It is not part of this change.
- The panel includes a drop zone. It has not been checked in a browser, and per-file byte progress is not shown.

## Consequences

- Users cannot see file contents in the library. They see metadata and can download through a later change.
- The client duplicate check is advisory, so two identical files can still be uploaded, as ADR 0044 allows.
- Client-side size and type checks are for user experience only. The server still enforces the limits and file rules.
