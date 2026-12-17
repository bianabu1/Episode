# ADR 0023: Login abuse limits

## Status

Accepted

## Context

Red Team finding RT-0017 concerned login brute force and password spraying. Two independent retests found gaps:

- A per-IP limit can be bypassed by an IPv6 client that rotates through a /64.
- A per-IP request rate of 60/min still allows about 86,400 guesses per day from one address.

A per-account lock (10 failures per 15 minutes, in `login_lockouts`) stops guessing against one account. It does not stop spraying one or two passwords across many accounts.

## Decision

- Login is limited to 60 requests per minute per client key. The key is the IPv4 address, or the IPv6 /64 prefix. The IPv6 prefix is taken after expanding `::`, so host bits never create extra buckets.
- Failed logins are capped at 20 per hour per client key across all accounts. Each attempt is reserved before the password is checked, which stops concurrent bursts from overshooting. A successful login refunds its reservation. Once exhausted, login returns 429 `rate_limited`. This allows about 480 guesses per day per client.
- When the failure-budget table is full, unknown clients are refused. Flooding the table therefore cannot reset other clients' budgets. Expired keys are pruned first.
- Each email is locked for 15 minutes after 10 failures within a rolling 15-minute window. Each attempt is counted in the database before the password is checked, using a row lock, so concurrent guesses are serialized. Lock state is kept in the database.
- Both the request limiter and the failure budget are in memory, so each API process enforces its own budget.

## Consequences

- Spraying from one client is bounded to about 480 guesses per day.
- A lockout can be renewed by an attacker, which is an accepted denial-of-service tradeoff.
- Clients that rotate IPs outside one /64 are not bounded by this layer. A global throttle or CAPTCHA would be needed for that case, and it is deferred.
- In a multi-replica deployment, limits apply per replica. A shared store such as Redis would be required for a global cap.
- The request limiter's LRU size is 50,000 keys per route. `@fastify/rate-limit` passes route-level `cache` to the route's store, so it takes effect.
- `trustProxy` is unset, so `request.ip` is the socket address. Behind a reverse proxy, all clients share one budget until `trustProxy` is set to a known hop count. This is an availability issue, not a bypass.
