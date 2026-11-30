/**
 * The audit log of the admin panel (ADR 0074): who changed what and when. Every admin change that succeeded (a PUT, POST or DELETE under
 * /api/admin/) is written here by the Worker itself, after the change, so no handler can forget it. There is no way to switch it off or
 * to delete a row through the API. Only the request (method, path, kind and id) is stored, never the body, which can be a whole template.
 *
 *   GET /api/admin/audit?limit=   the latest rows, newest first
 */

import { checkAccess } from './access';
import type { D1Database, SyncEnv } from './types';

/** Rows older than this are removed (a year is long enough to answer "who changed this?"). */
const KEEP_DAYS = 365;
const DAY_MS = 86_400_000;
const PRUNE_EVERY_MS = 24 * 60 * 60 * 1000;
const MUTATING = new Set(['PUT', 'POST', 'DELETE', 'PATCH']);

let schemaReady = false;
let lastPrune = 0;

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, owner TEXT NOT NULL, method TEXT NOT NULL, path TEXT NOT NULL, detail TEXT NOT NULL DEFAULT \'\', status INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS audit_log_ts ON audit_log (ts)'),
  ]);
  schemaReady = true;
}

/** For tests. */
export function resetAuditState(): void {
  schemaReady = false;
  lastPrune = 0;
}

/** Whether a request is an admin change that belongs in the log. */
export function isAuditable(method: string, pathname: string): boolean {
  return MUTATING.has(method) && pathname.startsWith('/api/admin/');
}

/** What was changed, without the body: the item's kind and id when the address names one. */
export function auditDetail(url: URL): string {
  const parts: string[] = [];
  for (const key of ['kind', 'id', 'name', 'path']) {
    const value = url.searchParams.get(key);
    if (value) parts.push(`${key}=${value.slice(0, 120)}`);
  }
  return parts.join(' ');
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

/** Writes one row. Never throws: a failing log must not undo or hide a change that was made. */
export async function recordAudit(db: D1Database, row: { ts: string; owner: string; method: string; path: string; detail: string; status: number }): Promise<void> {
  try {
    await ensureSchema(db);
    await db.prepare('INSERT INTO audit_log (ts, owner, method, path, detail, status) VALUES (?, ?, ?, ?, ?, ?)').bind(row.ts, row.owner, row.method, row.path, row.detail, row.status).run();
    const nowMs = Date.parse(row.ts);
    if (nowMs - lastPrune >= PRUNE_EVERY_MS) {
      lastPrune = nowMs;
      await db.prepare('DELETE FROM audit_log WHERE ts < ?').bind(new Date(nowMs - KEEP_DAYS * DAY_MS).toISOString()).run();
    }
  } catch {
    /* see above */
  }
}

export async function handleAudit(request: Request, env: SyncEnv, fetcher: typeof fetch = fetch): Promise<Response> {
  const access = await checkAccess(request, env, fetcher);
  if (!access.ok) return json({ error: access.message }, access.status);
  const url = new URL(request.url);
  if (url.pathname !== '/api/admin/audit' || request.method !== 'GET') return json({ error: 'Not found.' }, 404);
  const asked = Number(url.searchParams.get('limit') ?? '100');
  const limit = Number.isInteger(asked) && asked >= 1 && asked <= 500 ? asked : 100;
  await ensureSchema(env.DB);
  const { results } = await env.DB.prepare('SELECT ts, owner, method, path, detail, status FROM audit_log ORDER BY id DESC LIMIT ?').bind(limit).all<{ ts: string; owner: string; method: string; path: string; detail: string; status: number }>();
  return json({ rows: results });
}
