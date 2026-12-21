# 0141 · Private nightly D1 snapshots

## Context

Studio uses D1 for synced projects, catalogue records and settings. The optional R2 service of ADR 0078 has no bucket in this installation. The existing editor must keep running while a scheduled backup is introduced. Local browser drafts and static font and design assets are outside D1.

## Decision

Run `worker/nightlyBackup.ts` as a separate Cloudflare Worker. Its only entry point is a scheduled handler. It has a D1 binding and a dedicated private KV namespace. It has no application credentials, public address or HTTP handler. The application cannot access the archive. The R2 panel only describes R2.

Use the shared consistent SQL export of ADR 0140. Include the SQLite sequence of each autoincrement table even if its highest id was deleted. Write one uniquely named SQL value, read it back, then write a receipt with its SHA-256, byte length and table and row counts. Use receipts to select the newest 20 confirmed snapshots. Skip rotation on incomplete listings or missing confirmation. A failed write must never remove a good copy. Inspect unmatched SQL objects separately if a run fails.

## Operations

Use the pinned Wrangler in the repository. Keep account identifiers and configuration in a private file outside Git. Resolve the existing D1 and KV IDs with `wrangler d1 list --json` and `wrangler kv namespace list`. Check the D1 ID against the live Studio binding. The dedicated configuration has this shape.

```json
{
  "name": "rhinestone-studio-backup",
  "main": "<absolute path to worker/nightlyBackup.ts>",
  "compatibility_date": "2026-11-01",
  "workers_dev": false,
  "preview_urls": false,
  "d1_databases": [{ "binding": "DB", "database_name": "rhinestone-sync", "database_id": "<D1 ID>" }],
  "kv_namespaces": [{ "binding": "ARCHIVE", "id": "<ID of rhinestone-studio-nightly>" }],
  "triggers": { "crons": ["17 3 * * *"] },
  "observability": { "enabled": true }
}
```

Use `node_modules/.bin/wrangler deploy --dry-run --config "$NIGHTLY_CONFIG"` and check its target and both bindings. The corresponding deploy without `--dry-run` only updates the backup Worker. A Studio deployment or rollback leaves the backup schedule alone. Verify the only trigger is 03:17 UTC daily and examine scheduled invocations in the Worker logs. To pause, apply an empty crons array to the dedicated Worker with `wrangler triggers deploy --config "$NIGHTLY_CONFIG"`. Keep the namespace intact.

## Recovery

1. Run `node scripts/verify-nightly-backup.mjs` to fetch and verify the newest confirmed snapshot. The command replays the restore SQL on a disposable local D1 and checks the tables, row count, database and foreign keys. A missing, corrupt or stale latest backup fails the check. Review the scheduled execution logs on failure.
2. Use `--save` to keep a verified SQL file in the ignored `backups/nightly/` folder. To select a previous snapshot supply its exact filename from the `ok/` listing without the prefix. Preserve these files privately.
3. Before any real recovery, review a separate restored copy, pause writes, take a fresh safety export and follow ADR 0066. Verification never executes restore SQL against a remote database.

## Limits

SQL files larger than the [25 MiB KV value limit](https://developers.cloudflare.com/kv/platform/limits/) are split into numbered parts. The receipt covers the reassembled file. Monitor total storage and [Worker CPU and memory usage](https://developers.cloudflare.com/workers/platform/limits/) as data grows. The Worker builds the snapshot in memory. A failed or delayed run may leave an older snapshot as the latest usable copy. The archive is in the same Cloudflare account. Retain independent secure exports as protection against loss of account access. Keep original private assets and locally saved project files separately.
