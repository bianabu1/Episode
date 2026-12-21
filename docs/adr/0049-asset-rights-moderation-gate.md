# ADR 0049: Asset Rights and Moderation Gate

## Status

Accepted. This is a recommended default. The owner has not yet confirmed it.

## Context

EP-0322 (build guide line 1231) asks for rights confirmation records, moderation at upload and before generation, private storage with signed URLs, metadata stripping, lifecycle and retention, quotas, deletion verification, and restore tests.

Investigation found:

- No moderation or vision provider is verified (see ADR 0046 and `docs/integrations/PROVIDER_INTEGRATION_MATRIX.md`).
- Downloads proxy bytes through the API behind session auth (`sendVersionContent` in `apps/api/src/assets/asset-routes.ts`). No public URL exists, so there is nothing to sign yet.
- There is no delete path. Archive replaces delete (ADR 0044).
- No durable storage adapter or image library exists, so metadata stripping cannot be implemented honestly.
- Retention and erasure policy is an open owner decision (blueprint §30.10).

## Decision

This slice adds a moderation port and a fail-closed gate. Everything else in EP-0322 is deferred.

- **Moderator port.** `AssetModerator.review(bytes, contentType)` returns `approved` or `rejected`. It lives beside `AssetScanner` in `apps/api/src/assets/asset-storage.ts`.
- **Gate order on ingest.** The sniffed type is checked first. The scanner runs next when configured (no scanner means `pending`). The moderator runs next when configured, whether or not a scanner is set. Only an explicit `approved` verdict passes (fail closed: any other value returns 422 `moderation_rejected`). Rejections happen before any bytes are stored. Otherwise the version is stored as `clean`.
- **Usability.** Only `clean` versions can be downloaded or used as scene references (ADR 0048), so a moderated version is usable only after both gates pass.
- **No default provider.** No moderator is wired by default. The server option `assetModerator` is optional, as the scanner is.
- **Production requires a scanner and a moderator.** `buildServer` throws at startup when `NODE_ENV` is anything other than `development` or `test` and either an asset scanner or an asset moderator is missing (owner choice, security review of `1562c35`; widened so unknown environments fail closed, then extended to the scanner in the review of `23df0fd`). Local and test runs keep the scan-only or no-scanner default.
- **Scanner verdict is fail-closed.** Only an explicit `clean` scan verdict passes; any other value returns 422 `malware_detected` before storage.
- **Deferred.**
  - Signed URLs: no public URL exists to sign. Revisit if storage moves to a bucket with public links.
  - Metadata stripping: no image library is approved. Implement when a library is chosen.
  - Hard deletion and retention: policy unknown. Archive stays the only removal path.
  - Rights confirmation records: the `rights_status` column exists (migration `0010`). A dedicated confirmation record needs the owner's rights wording.
  - Quota enforcement beyond trial spend caps (ADR 0042) is deferred.

## Blocker for production

Production refuses to start without a moderator, but no verified moderation provider exists yet. Customer uploads stay blocked until a provider's data-use terms are verified. This is the same blocker as EP-0319 (ADR 0046).

## Consequences

- A rejected file is never stored, so no migration is needed.
- Behavior is unchanged in `development` and `test` when no moderator is configured. Existing tests keep passing.
- Tests run as superuser on PGlite, so RLS and grants are not exercised. This gap is shared by all phases.
