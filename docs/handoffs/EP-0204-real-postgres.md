# Handoff: Real PostgreSQL run (EP-0204, first slice)

Date: 2026-12-23
Author: Copilot
Phase / task ID: EP-0204 (in_progress). Was blocked on a `DATABASE_URL` from the owner.
Branch / commit: feature/EP-0413-routing-engine / see git log for the EP-0204 commit

## Done

- Added `embedded-postgres@16.16.0-beta.19`, `pg` and `@types/pg` as root devDependencies. The package ships real PostgreSQL 16.16 server binaries, so no owner database or credentials are needed.
- `packages/db/test/real-postgres.test.ts` starts a throwaway server on a free local port with a test-only password in the file. The server stops at the end of the run. It is not the owner's database and no secret is committed.
- Three tests:
  1. All migrations apply through the production runner (`migrate`) on the real server.
  2. `episode_app` has no direct table access (SQLSTATE 42501).
  3. Row-level security on `scenes` returns no rows without a tenant context, zero rows for another tenant, and one row for the owning tenant. The grant to `episode_app` is test-only and revoked afterwards.
  4. Authorization functions refuse a tenant call that names another organization: a scene read through the wrong organization returns `P0002`, a read or create with no membership returns `42501`.
  5. Exactly one of three concurrent deliveries of the same provider event claims it (G1). This needs a real server: PGlite is single-connection and cannot show the race.
  6. An asset download is served to the owning organization and refused to another, through `get_asset_version_for_download` (storage path).

## Remaining surfaces

- Cache keys, other background jobs and logs: no such code exists in the repository yet, so there is nothing to test.
- The `postinstall` script of `@embedded-postgres/windows-x64` (a symlink helper that does nothing unless its JSON file exists) is not approved. The server runs without it.

## Evidence

| Check | Result | Command or link |
|---|---|---|
| Real PostgreSQL tenant isolation | 3 of 3 pass (PostgreSQL 16.16) | `npx vitest run packages/db/test/real-postgres.test.ts` |
| db typecheck | Pass | `npm run typecheck -w @episode/db` |
| Full suite | 686 of 686 pass | `npx vitest run` |

## Not done or blocked

| Item | Reason | Owner |
|---|---|---|
| Cross-tenant tests for API authorization, storage paths, cache keys, background jobs, event messages and logs | Acceptance of EP-0204 covers all of them. This slice covers the database surface only | Next EP-0204 work |
| Deployed environment with an owner database | Not needed for the database surface. EP-0208 still needs a deployed environment | Owner |

## Decisions made (and whether delegated)

- Used a local embedded server instead of waiting for `DATABASE_URL`. Delegated under "approve everything".
- Pinned the 16.16 beta build of the package, because stable releases were not published for Postgres 16.16 at this version.

## Next step

- Extend the real-server suite to the other surfaces listed above, starting with API authorization and the job and event paths.
