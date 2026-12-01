/**
 * View links (ADR 0079, plan 2.5): a link a customer can open without a login to look at a design.
 *
 *   POST   /api/share          Access. body {name, project, preview, days} -> {token, expiresAt}. Stores the design under a random token.
 *   GET    /api/share          Access. the owner's links, newest first (no data).
 *   DELETE /api/share/<token>  Access, the owner's own link only. Revokes it.
 *   GET    /api/share/<token>  NO login check: the token is the key. {name, stones, expiresAt, preview, project}.
 *
 * The token is 128 random bits, so it cannot be guessed; a link expires (14 days by default, 90 at most) and the owner can revoke it. An unknown, an
 * expired and a revoked link all answer the same, so nothing can be learned by trying. Only the one design behind the token is ever served. The read
 * route is the only one without Access, and it only works for a visitor when the owner's Access policy lets `/share/*` and `/api/share/*` through (a
 * bypass rule for those two paths): without it a visitor is stopped at the edge, as for the rest of the site.
 */

import { checkAccess } from './access';
import { recordAudit } from './audit';
import type { D1Database, SyncEnv } from './types';

export const DEFAULT_DAYS = 14;
export const MAX_DAYS = 90;
/** The design inside a link (the project file as text) and the stones drawn on the page. */
const MAX_PROJECT_CHARS = 1_500_000;
const MAX_PREVIEW_STONES = 20_000;
const MAX_ACTIVE_LINKS = 50;
const DAY_MS = 86_400_000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

let schemaReady = false;

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS shares (token TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, stones INTEGER NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, preview TEXT NOT NULL, project TEXT NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS shares_owner ON shares (owner, created_at)'),
  ]);
  schemaReady = true;
}

/** For tests. */
export function resetShareState(): void {
  schemaReady = false;
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', ...extra } });
}

const NOT_FOUND = () => json({ error: 'This link does not exist or has expired.' }, 404);

/** 128 random bits as 22 characters of base64url. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

interface CreateBody { name?: unknown; project?: unknown; preview?: unknown; days?: unknown }

/** The preview as [x, y, diameter] rows, or null when it is not that. */
function sanePreview(value: unknown): number[][] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_PREVIEW_STONES) return null;
  const out: number[][] = [];
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== 3 || !row.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    out.push([Math.round(row[0]! * 1000) / 1000, Math.round(row[1]! * 1000) / 1000, Math.round(row[2]! * 1000) / 1000]);
  }
  return out;
}

export async function handleShare(request: Request, env: SyncEnv, fetcher: typeof fetch = fetch, now: () => string = () => new Date().toISOString()): Promise<Response> {
  const { pathname } = new URL(request.url);
  const db = env.DB;
  const token = pathname.startsWith('/api/share/') ? pathname.slice('/api/share/'.length) : null;

  // reading a link needs no login: the token is the key
  if (token !== null && request.method === 'GET') {
    if (!TOKEN_PATTERN.test(token)) return NOT_FOUND();
    await ensureSchema(db);
    const row = await db.prepare('SELECT name, stones, expires_at, preview, project FROM shares WHERE token = ?').bind(token).first<{ name: string; stones: number; expires_at: string; preview: string; project: string }>();
    if (!row || Date.parse(row.expires_at) <= Date.parse(now())) return NOT_FOUND();
    return json({ name: row.name, stones: row.stones, expiresAt: row.expires_at, preview: JSON.parse(row.preview), project: row.project });
  }

  const access = await checkAccess(request, env, fetcher);
  if (!access.ok) return json({ error: access.message }, access.status);
  await ensureSchema(db);
  const time = now();

  if (pathname === '/api/share' && request.method === 'GET') {
    const { results } = await db.prepare('SELECT token, name, stones, created_at, expires_at FROM shares WHERE owner = ? ORDER BY created_at DESC LIMIT 200').bind(access.owner).all<{ token: string; name: string; stones: number; created_at: string; expires_at: string }>();
    return json({ links: results.map((r) => ({ token: r.token, name: r.name, stones: r.stones, createdAt: r.created_at, expiresAt: r.expires_at, expired: Date.parse(r.expires_at) <= Date.parse(time) })) });
  }

  if (pathname === '/api/share' && request.method === 'POST') {
    const text = await request.text();
    if (text.length > MAX_PROJECT_CHARS + 600_000) return json({ error: 'Too large.' }, 413);
    let body: CreateBody;
    try {
      body = JSON.parse(text) as CreateBody;
    } catch {
      return json({ error: 'Bad JSON.' }, 400);
    }
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const preview = sanePreview(body.preview);
    if (typeof body.project !== 'string' || body.project.length === 0 || body.project.length > MAX_PROJECT_CHARS || !preview) return json({ error: 'Bad design.' }, 400);
    const asked = Number(body.days ?? DEFAULT_DAYS);
    const days = Number.isInteger(asked) && asked >= 1 && asked <= MAX_DAYS ? asked : DEFAULT_DAYS;

    // a limit on live links per person, so a loop cannot fill the database
    const active = await db.prepare('SELECT COUNT(*) AS n FROM shares WHERE owner = ? AND expires_at > ?').bind(access.owner, time).first<{ n: number }>();
    if ((active?.n ?? 0) >= MAX_ACTIVE_LINKS) return json({ error: 'Too many active links. Revoke one first.' }, 429);

    const newToken_ = newToken();
    const expiresAt = new Date(Date.parse(time) + days * DAY_MS).toISOString();
    await db.prepare('INSERT INTO shares (token, owner, name, stones, created_at, expires_at, preview, project) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(newToken_, access.owner, name || 'Design', preview.length, time, expiresAt, JSON.stringify(preview), body.project).run();
    await recordAudit(db, { ts: time, owner: access.owner, method: 'POST', path: '/api/share', detail: `stones=${preview.length} days=${days}`, status: 200 });
    return json({ ok: true, token: newToken_, expiresAt });
  }

  if (token !== null && request.method === 'DELETE') {
    if (!TOKEN_PATTERN.test(token)) return NOT_FOUND();
    const mine = await db.prepare('SELECT token FROM shares WHERE token = ? AND owner = ?').bind(token, access.owner).first<{ token: string }>();
    if (!mine) return NOT_FOUND();
    await db.prepare('DELETE FROM shares WHERE token = ? AND owner = ?').bind(token, access.owner).run();
    await recordAudit(db, { ts: time, owner: access.owner, method: 'DELETE', path: '/api/share', detail: 'revoked', status: 200 });
    return json({ ok: true });
  }

  return json({ error: 'Not found.' }, 404);
}
