# ADR 0074: Audit log, event limits, clock safety, error pages, and planning the presses

**Status:** accepted and built (2026-11-30) · **Date:** 2026-11-30

## Why

A review of the private site found gaps that cost nothing until the day they matter: nobody could see who changed the catalog or the site text, one script could fill the
events table, a device with a wrong clock would win every sync conflict for ever, and most pages had no "stopped working" page. The garment view also lacked three tools
that were on the list: where to put the joins so a part takes the fewest presses, turning every second sheet, and a 3 x 3 preview of the sheet.

## Decisions

**Audit log** (`worker/audit.ts`). The Worker itself (`worker/index.ts`), not each handler, writes a row for every admin change that succeeded (PUT, POST, DELETE
under `/api/admin/`): time, the signed-in person, method, path and the kind and id from the address. Never the body (it can be a whole template). A failing log never undoes
or hides a change. There is no API to switch it off, edit it or delete rows; rows older than a year are removed. It is read at `GET /api/admin/audit` and shown in the admin
panel under "Change log".

**Event limit.** `POST /api/track/event` stores at most 300 events a minute per person (counted from the database, so it holds across Worker instances); more get 429.
A browser sends a handful a minute.

**Clock safety.** `PUT /api/sync/item` replaces an `updatedAt` more than 5 minutes ahead of the server's time with the server's time. Without it a device whose clock
is a year ahead would win every conflict until then. A device a little ahead (under 5 minutes) is left alone.

**Error pages.** Every page folder has an `error.tsx` (`StudioError`), the root has `global-error.tsx` and `not-found.tsx`. A test fails if a new page is added without one.

**Fewest presses** (`findFewestPresses`). Tries 49 positions of the sheet grid, then 48 round the best, and chooses the fewest presses, then the fewest slivers (a press for under
10 % of the sheet), then the smallest offset: always the same answer. It is never worse than laying the sheets from the corner, because the corner is one of the positions tried.
It rarely wins on a pocket and sometimes on a leg (measured: a jeans leg, size S, on a 100 mm sheet: 28 presses instead of 30).

**Turning sheets** (`turnAlternate`). Every second sheet (a chessboard) is turned half a turn in its own plane: the same cut file, pressed the other way round. Never turned over: a
mirror image is a different file. The joins with a turned copy are checked (`checkTurnedSeam`) against the same minimum distance as before.

**3 x 3 preview** (`tileSheetPoints`, `SheetPreview`). Nine sheets edge to edge with the joins marked, turned or not as chosen.

## Not done, and why

- **Open Graph image and share cards:** the site is behind Cloudflare Access, so a chat app cannot fetch a preview. It would only matter on a public site.
- **Share link and version history:** already built (`shareLink.ts`, `versionHistory.ts`), the old list was out of date.
- **Retention of events:** already built (`pruneOld`, set in the admin panel).
