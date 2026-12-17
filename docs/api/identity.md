# Identity API contract

Black-box contract for the identity endpoints. Base URL is the API origin.
All bodies are JSON. Errors use the shape `{ "error": { "code", "message", "requestId" } }`.

## Session cookie

Issued by `POST /auth/login`:

- Name: `episode_session`
- Flags: `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=<seconds>`
- `Secure` is present unless `NODE_ENV` is `development` or `test`. `NODE_ENV` defaults to `production`, so an unset value fails closed.

## Endpoints

| Method | Path | Auth | Request body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/auth/register` | none | `{ email, password }` | 202 `{ accepted: true }` (same body for new and existing emails) | 400 (invalid input or unknown fields), 429 (rate limited) |
| POST | `/auth/login` | none | `{ email, password }` | 200 `{ userId }` + session cookie | 401 `invalid_credentials` (same body for unknown email and wrong password), 429 (rate limited) |
| POST | `/auth/logout` | cookie (optional) | none | 204, cookie cleared | none |
| GET | `/me` | cookie | none | 200 `{ userId, organizations }` | 401 without a valid session |
| GET | `/organizations` | cookie | none | 200 `{ organizations: [{ id, slug, name, role }] }` | 401 |
| POST | `/organizations` | cookie | `{ slug, name }` | 201 `{ id }`; caller becomes `organization_owner` | 400 (invalid input or unknown fields), 401 |
| GET | `/organizations/:orgId` | cookie | none | 200 `{ organizationId, role }` | 404 `not_found` for non-members, missing orgs, and malformed IDs; 401 |

## Validation rules

- `email`: valid email, max 254 characters.
- `password`: 1 to the server maximum length.
- `slug`: lowercase letters, digits, and hyphens; 3 to 40 characters; must start and end with a letter or digit.
- `name`: 1 to 120 characters.
- Unknown fields in any body are rejected with 400.

## Behavior guarantees

- A session is invalid after logout. Reusing its cookie returns 401.
- A caller cannot learn whether an organization exists unless they are a member. Non-member, missing, and malformed IDs return the same 404 `error.code` and `error.message`.
- Login failures for unknown email and wrong password return the same status, code, and message.
- Register returns the same 202 body whether or not the email already has an account.
- Register allows 30 requests per minute per client IP. Login allows 20 requests per minute per client IP and email. Excess requests return 429.
- Clients cannot set privileged attributes (such as roles) through registration or organization creation.

## Out of scope for this contract

Invites, role changes, rate limiting, and deployed-environment wiring are not covered here.
