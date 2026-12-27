/**
 * A backup of the database into R2, on a schedule (ADR 0078, plan 2.4).
 *
 * The file is plain SQL in the same shape `wrangler d1 export` writes (CREATE TABLE, then one INSERT per row), so `scripts/d1-restore-sql.mjs` and
 * `scripts/backup-d1.sh restore` take it as it is. Read all tables in one D1 batch transaction, including the schema used to decode them.
 * Without the `BACKUP` binding (the owner has not made a bucket) nothing happens.
 *
 *   GET  /api/admin/backups        the backups in the bucket, newest first
 *   POST /api/admin/backups/run    make one now
 */

import { checkAccess } from './access';
import { validStudio2Revision } from './studio2Format';
import { validStudio3Copy } from './studio3Format';
import type { BackupEnv, D1Database } from './types';

const PREFIX = 'backups/rhinestone-sync-';
/** The newest backups kept; older ones are removed after a new one is written. */
export const KEEP_BACKUPS = 20;

/** SQL text of one value: text in single quotes (doubled inside), numbers as they are, nothing as NULL. */
export function sqlValue(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  return `'${String(value).replace(/'/g, "''")}'`;
}

const quoteName = (name: string) => `"${name.replace(/"/g, '""')}"`;

interface MasterRow { type: string; name: string; sql: string | null }
type Row = Record<string, unknown>;

/** Reject incomplete revisions even if the source was damaged before the snapshot. */
async function checkSyncRows(items: Row[], chunks: Row[]) {
  const key = (row: Row) => JSON.stringify([row.owner, row.kind, row.id]);
  const byItem = new Map<string, Map<unknown, string>>();
  for (const row of chunks) {
    const id = key(row);
    const parts = byItem.get(id) ?? new Map();
    if (typeof row.data !== 'string' || parts.has(row.n)) throw Error('Invalid sync chunk');
    parts.set(row.n, row.data);
    byItem.set(id, parts);
  }
  for (const row of items) {
    const parts = byItem.get(key(row)) ?? new Map();
    if (parts.size !== row.chunks || (row.deleted === 1) !== (parts.size === 0)) throw Error('Incomplete sync item');
    for (let n = 0; n < parts.size; n++) if (!parts.has(n)) throw Error('Missing sync chunk');
    if (row.kind === 'studio2' && !row.deleted) {
      const body = Array.from({ length: parts.size }, (_, n) => parts.get(n)).join('');
      if (!validStudio2Revision(body, row.id, row.updated_at)) throw Error('Invalid or mismatched Studio revision');
    }
    if (row.kind === 'studio3') {
      const body = Array.from({ length: parts.size }, (_, n) => parts.get(n)).join('');
      if (row.deleted || !(await validStudio3Copy(body, row.id, row.updated_at)))
        throw Error('Invalid or mismatched Studio 3 project copy');
    }
    byItem.delete(key(row));
  }
  if (byItem.size) throw Error('Orphan sync chunks');
}

/** Every table (CREATE statement, then its rows) and then every index, as SQL text. */
export async function dumpDatabase(db: D1Database, requiredTables: string[] = []): Promise<{ sql: string; tables: number; rows: number }> {
  const schema = "SELECT type, name, sql FROM sqlite_master WHERE name NOT GLOB '_cf*' AND name NOT GLOB 'sqlite_*' AND sql IS NOT NULL ORDER BY type DESC, name";
  const { results } = await db.prepare(schema).all<MasterRow>();
  const tables = results.filter((r) => r.type === 'table');
  const indexes = results.filter((r) => r.type === 'index');
  if (!tables.length) throw Error('No tables to back up');
  if (requiredTables.some(name => !tables.some(table => table.name === name))) throw Error('Missing required table');
  const auto = tables.filter(table => /\bAUTOINCREMENT\b/i.test(table.sql ?? ''));
  // The initial lookup only supplies table names for the batch. All row reads
  // share one transaction, even if an upload changes the number of chunks.
  const [verified, ...rowsByTable] = await db.batch([
    db.prepare(schema),
    ...tables.map(table => db.prepare(`SELECT * FROM ${quoteName(table.name)} ORDER BY rowid`)),
    ...(auto.length ? [db.prepare('SELECT name, seq FROM sqlite_sequence ORDER BY name')] : []),
  ]) as { results: Row[] }[];
  const sequences = auto.length ? rowsByTable.pop()?.results : [];
  if (!sequences) throw Error('Missing database sequences');
  if (JSON.stringify(verified.results) !== JSON.stringify(results) || rowsByTable.length !== tables.length)
    throw Error('Database schema changed during backup');
  const data = new Map(tables.map((table, i) => [table.name, rowsByTable[i].results]));
  await checkSyncRows(data.get('items') ?? [], data.get('chunks') ?? []);
  const out: string[] = [];
  let rows = 0;
  for (const table of tables) {
    out.push(`${table.sql};`);
    const quoted = quoteName(table.name);
    for (const row of data.get(table.name)!) {
      const columns = Object.keys(row);
      out.push(`INSERT INTO ${quoted} (${columns.map(quoteName).join(', ')}) VALUES (${columns.map((c) => sqlValue(row[c])).join(', ')});`);
      rows++;
    }
    data.delete(table.name);
  }
  for (const index of indexes) out.push(`${index.sql};`);
  // The highest id may have been deleted. Inserting the surviving rows alone
  // would then reuse an id that SQLite had already allocated.
  for (const { name, seq } of sequences) {
    if (!auto.some(table => table.name === name)) continue;
    if (!Number.isSafeInteger(seq)) throw Error('Invalid database sequence');
    out.push(`DELETE FROM sqlite_sequence WHERE name = ${sqlValue(name)};`);
    out.push(`INSERT INTO sqlite_sequence (name, seq) VALUES (${sqlValue(name)}, ${seq});`);
  }
  return { sql: `${out.join('\n')}\n`, tables: tables.length, rows };
}

const stamp = (time: string) => time.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

/** Makes a backup and removes the oldest beyond `KEEP_BACKUPS`. Null when there is no bucket. */
export async function runBackup(env: BackupEnv, time: string = new Date().toISOString()): Promise<{ key: string; bytes: number; tables: number; rows: number; removed: number } | null> {
  if (!env.BACKUP) return null;
  const { sql, tables, rows } = await dumpDatabase(env.DB);
  const base = `${PREFIX}${stamp(time)}`;
  let key = base + '.sql';
  const options = { onlyIf: { etagDoesNotMatch: '*' } };
  if (await env.BACKUP.put(key, sql, options) === null) {
    key = base + '-' + crypto.randomUUID() + '.sql';
    if (await env.BACKUP.put(key, sql, options) === null) throw Error('Backup already exists');
  }
  const persisted = await env.BACKUP.get(key);
  if (!persisted || await persisted.text() !== sql) throw Error('Backup readback failed');
  const { objects } = await env.BACKUP.list({ prefix: PREFIX });
  const old = objects.map((o) => o.key).sort().reverse().slice(KEEP_BACKUPS);
  if (old.length > 0) await env.BACKUP.delete(old);
  return { key, bytes: new TextEncoder().encode(sql).length, tables, rows, removed: old.length };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

export async function handleBackup(request: Request, env: BackupEnv, fetcher: typeof fetch = fetch, now: () => string = () => new Date().toISOString()): Promise<Response> {
  const access = await checkAccess(request, env, fetcher);
  if (!access.ok) return json({ error: access.message }, access.status);
  const { pathname } = new URL(request.url);
  if (!env.BACKUP) return json({ enabled: false, backups: [] });
  if (pathname === '/api/admin/backups' && request.method === 'GET') {
    const { objects } = await env.BACKUP.list({ prefix: PREFIX });
    const backups = objects.map((o) => ({ key: o.key, bytes: o.size, uploaded: typeof o.uploaded === 'string' ? o.uploaded : o.uploaded.toISOString() })).sort((a, b) => b.key.localeCompare(a.key));
    return json({ enabled: true, backups });
  }
  if (pathname === '/api/admin/backups/run' && request.method === 'POST') {
    const result = await runBackup(env, now());
    return json({ ok: true, ...result });
  }
  return json({ error: 'Not found.' }, 404);
}
