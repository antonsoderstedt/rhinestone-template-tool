# ADR 0079: View links for customers

**Status:** accepted and built (2026-12-01) · Plan item 2.5 · Follows ADR 0035 (sync) and the design share link (`app/lib/shareLink.ts`)

## Why

The share link that carries a whole design in its address opens in the studio, which is behind Cloudflare Access, so a customer cannot see it. The owner wants to show a customer a design (and later get a comment) without giving them a login.

## Decision

A **view link**: the owner makes it from the export dialog ("Make a view link", for 1, 7, 14, 30 or 90 days); the Worker stores the design under a random token and the customer opens `/share/#<token>`, a page with no menu that shows the design as stones on flock (six flock colours), its name, size and end date, and a button that opens a copy in the studio (the existing share link, which needs a login).

- **The token is the key.** 128 random bits (22 characters base64url), after the `#`, so the browser does not send it with the page request. An unknown, a badly written, an expired and a revoked link answer the same 404, so nothing is learned by trying. Only the one design behind the token is served, never anything of the owner's.
- **Limits.** At most 50 live links per person, 90 days at the longest, a design of at most 1.5 million characters and 20,000 stones. The owner lists and revokes their own links (a link of another owner is "not found"); making and revoking are in the audit log.
- **Only one route has no login check** (`GET /api/share/<token>`), the rest (make, list, revoke) check Access as every other route. The response says `noindex` and `no-store`.
- A visit to `/share/` is not synced and not counted (`SyncManager`, `TrackingManager`), and the page has no top menu.

## What the owner has to do

The site is behind Access at the edge, so a customer is stopped before the Worker, as for every page. For the link to work for a customer, add **one bypass rule in the Cloudflare Access policy** for exactly two paths, `/share/*` and `/api/share/*`, and nothing else. This is the security decision, and it is the owner's: **without the rule the links work only for people who can log in**, which is the safe default, and nothing is exposed.
`scripts/deploy-private.sh` lists `/api/share` and `/api/share/*` in `run_worker_first` so the Worker (not the static files) answers them.

## Verified

`tests/workerShare.test.ts` runs it on Miniflare's real D1 (a visitor with no token reads a link; creating, listing and revoking need a login; the same answer for unknown, bad and expired; 14 days by default and the limits; refusing malformed designs; the 50-link limit and expiry; another owner's link cannot be revoked; audit rows). `tests/viewLinks.test.ts` tests the client. `e2e/rhinestone.spec.ts` makes a link in the studio, opens it in a fresh browser context with no cookies, sees the design and no menu, revokes it and sees "does not exist". Not run: through a real Access bypass rule (the owner's account).

## Not done

Comments from the customer, an approval button, a password on a link, and a picture that follows the colours of the stones (the view shows crystal stones). Add them if the owner asks.
