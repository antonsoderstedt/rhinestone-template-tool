# ADR 0078: A nightly backup of the database into R2

**Status:** accepted and built (2026-12-01), waiting for the owner's bucket · Plan item 2.4 · Follows ADR 0066

## Decision

The Worker has a `scheduled` handler (`worker/backup.ts`, wired in `worker/index.ts`) that writes the whole database to an R2 bucket as plain SQL in the shape `wrangler d1 export` writes, so
`scripts/d1-restore-sql.mjs` and `scripts/backup-d1.sh restore FILE --yes` take it as it is. A Worker cannot call `wrangler`, so it reads every table itself, in pages of four rows (a row of the sync
tables can be 300,000 characters), and quotes the values (text in single quotes with the quotes doubled, numbers as numbers, nothing as `NULL`). It keeps the newest 20 files.

It is off until the owner has a bucket: `scripts/deploy-private.sh` adds the R2 binding `BACKUP` and the cron trigger (`17 3 * * *`, every night) only when `CF_BACKUP_BUCKET` is set in `.env.cloudflare`. Without the binding the Worker does nothing and the
admin panel's new "Backup" tab says how to switch it on. The tab also lists the backups and has "Back up now" (`POST /api/admin/backups/run`, which the audit log records like any admin change).

## Verified

`tests/workerBackup.test.ts` runs the whole thing on Miniflare's real D1 and R2: data with a 650,000-character text, a text with quotes, a line break and a semicolon, and a deleted item; a backup is made through the Worker; the file is put through the restore rewrite
and run on a second, empty database; every row of `items` and `chunks` is equal and the long text equal down to the byte. Also: no bucket means nothing happens; the newest 20 are kept; the same database gives the same file; a request without Access is refused.

## Not verified, and limits

- Not run against a real R2 bucket or a real cron trigger (the owner has not made a bucket). The R2 calls are `put`, `list` and `delete`, the same ones Miniflare runs.
- **CPU time.** A Worker on the free plan has 10 ms of CPU per invocation; reading and quoting many megabytes may exceed it. A small database should pass; if the nightly run fails with a CPU error, the Workers Paid plan (30 s) is the fix. The run is read-only and writes one object, so a failure loses nothing.
- Restoring is still the deliberate manual step of ADR 0066.
