/**
 * A backup of the database into R2, on a schedule (ADR 0078, plan 2.4).
 *
 * The file is plain SQL in the same shape `wrangler d1 export` writes (CREATE TABLE, then one INSERT per row), so `scripts/d1-restore-sql.mjs` and
 * `scripts/backup-d1.sh restore` take it as it is. Written by the Worker itself, because a Worker cannot call `wrangler`: every table is read in small
 * pages (a row of the sync tables can hold 300,000 characters) and quoted here. Without the `BACKUP` binding (the owner has not made a bucket) nothing happens.
 *
 *   GET  /api/admin/backups        the backups in the bucket, newest first
 *   POST /api/admin/backups/run    make one now
 */

import { checkAccess } from './access';
import type { BackupEnv, D1Database } from './types';

const PREFIX = 'backups/rhinestone-sync-';
/** The newest backups kept; older ones are removed after a new one is written. */
export const KEEP_BACKUPS = 20;
/** Rows read at a time: a row can be 300,000 characters, so a page stays small. */
const PAGE_ROWS = 4;

/** SQL text of one value: text in single quotes (doubled inside), numbers as they are, nothing as NULL. */
export function sqlValue(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  return `'${String(value).replace(/'/g, "''")}'`;
}

const quoteName = (name: string) => `"${name.replace(/"/g, '""')}"`;

interface MasterRow { type: string; name: string; sql: string | null }

/** Every table (CREATE statement, then its rows) and then every index, as SQL text. */
export async function dumpDatabase(db: D1Database): Promise<{ sql: string; tables: number; rows: number }> {
  const { results } = await db.prepare("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE '_cf%' AND name NOT LIKE 'sqlite%' AND sql IS NOT NULL ORDER BY type DESC, name").all<MasterRow>();
  const tables = results.filter((r) => r.type === 'table');
  const indexes = results.filter((r) => r.type === 'index');
  const out: string[] = [];
  let rows = 0;
  for (const table of tables) {
    out.push(`${table.sql};`);
    const quoted = quoteName(table.name);
    for (let offset = 0; ; offset += PAGE_ROWS) {
      const page = await db.prepare(`SELECT * FROM ${quoted} ORDER BY rowid LIMIT ${PAGE_ROWS} OFFSET ${offset}`).all<Record<string, unknown>>();
      for (const row of page.results) {
        const columns = Object.keys(row);
        out.push(`INSERT INTO ${quoted} (${columns.map(quoteName).join(', ')}) VALUES (${columns.map((c) => sqlValue(row[c])).join(', ')});`);
        rows++;
      }
      if (page.results.length < PAGE_ROWS) break;
    }
  }
  for (const index of indexes) out.push(`${index.sql};`);
  return { sql: `${out.join('\n')}\n`, tables: tables.length, rows };
}

const stamp = (time: string) => time.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

/** Makes a backup and removes the oldest beyond `KEEP_BACKUPS`. Null when there is no bucket. */
export async function runBackup(env: BackupEnv, time: string = new Date().toISOString()): Promise<{ key: string; bytes: number; tables: number; rows: number; removed: number } | null> {
  if (!env.BACKUP) return null;
  const { sql, tables, rows } = await dumpDatabase(env.DB);
  const key = `${PREFIX}${stamp(time)}.sql`;
  await env.BACKUP.put(key, sql);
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
