# ADR 0033: Asset Library

## Status

Accepted. Storage and scanning are provisional until the provider decisions below are made.

## Context

EP-0307 requires that a file from one tenant is unreachable by guessing another tenant's path or signed URL, and that unsafe file types are rejected server-side. Uploads reach the API as JSON, so no multipart dependency is needed.

## Decision

- **Storage keys are server-generated.** Keys follow `orgs/<orgId>/assets/<assetId>/<versionId>`. Clients never supply a key, and downloads never expose one.
- **Tenant isolation is enforced in Postgres.** `assets` and `asset_versions` use FORCE RLS on `app.org_id`. Access goes through SECURITY DEFINER functions that resolve the caller from the session token and require an agency role. Non-members get 404 on reads and 403 on writes. Client-grant access is deferred.
- **Type comes from magic bytes.** `sniffAssetType` recognises PNG, JPEG, GIF, WEBP, PDF and MP4. MP4 requires an `ftyp` box with a known MP4 major brand (`isom`, `iso2`–`iso6`, `mp41`, `mp42`, `avc1`, `dash`), so HEIC, AVIF and M4A are rejected. Anything else is rejected with 422 `unsupported_file_type`. The kind (image, video, document) is derived from the sniff, not from the client.
- **Upload order:** validate body, check write permission, sniff, scan, store bytes, write the database row. The write permission check runs first so unauthorised callers never reach storage.
- **Scanning fails closed.** An infected file returns 422 `malware_detected` and is never stored. With no scanner configured, the version is recorded as `pending`, and downloading it returns 409 (SQLSTATE 55000 mapping).
- **Downloads are verified.** Bytes are re-hashed against the stored SHA-256 before they are returned. A mismatch returns 500 `integrity_failed`. Responses use `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.

## Known gaps

- **Memory storage is not durable.** `createMemoryAssetStorage()` is the default. Files are lost on restart and are not shared across processes. A durable object-storage adapter is required before production. The provider is an open decision.
- **Orphan objects.** If the bytes are stored but the database write then fails, the object remains with no row pointing at it. This is accepted for now. A periodic sweep that deletes objects with no matching `asset_versions.storage_key` should be added with the durable adapter.
- **No malware scanner yet.** The scanner is an injected port. Until a provider is chosen, every upload stays `pending` and cannot be downloaded.
- **Superuser-only verification.** Tests run on PGlite as superuser, so grants and FORCE RLS are not exercised here. This is the same limitation recorded for EP-0305 and EP-0306.

## Consequences

- Uploads are limited to 25 MB decoded. The route body limit is set just above the base64 expansion of that size.
- The BFF allowlist does not yet include asset paths. They must be added with the asset UI.
