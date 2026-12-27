/**
 * The sync API: one row per saved item (a design, a file, a calibration profile), kept per Access user.
 *
 *   GET  /api/sync/manifest                       what the server has (no data)
 *   GET  /api/sync/studio3                        explicit project copies, separate from automatic sync
 *   GET  /api/sync/item?kind=&id=                 one item's data, raw, with its time in headers
 *   PUT  /api/sync/item?kind=&id=&updatedAt=[&deleted=1]   the body is the item's data, raw
 *
 * Data is stored as text in chunks that fit a database row. Studio 2 revisions are validated before replacing
 * the previous version. A deletion is kept as an item without data, so the other devices learn of it.
 */

import { checkAccess } from './access';
import { parseStudio2Revision, record } from './studio2Format';
import { studio3Header, validStudio3Copy } from './studio3Format';
import type { D1Database, SyncEnv } from './types';

export const SYNC_KINDS = ['template', 'asset', 'htv', 'papercraft', 'studio2', 'calibration', 'settings', 'fontpref', 'designpref', 'font'] as const;
const KIND_SET: ReadonlySet<string> = new Set([...SYNC_KINDS, 'studio3']);
const ID_PATTERN = /^[A-Za-z0-9._:~-]{1,160}$/;
const CHUNK_CHARS = 300_000;
const MAX_BODY_CHARS = 30_000_000;
/** Reject outliers before writing. Changing only the header makes the payload unreadable. */
const MAX_CLOCK_AHEAD_MS = 5 * 60_000;

let schemaReady = false;

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS items (owner TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, updated_at TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, chunks INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (owner, kind, id))'),
    db.prepare('CREATE TABLE IF NOT EXISTS chunks (owner TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (owner, kind, id, n))'),
  ]);
  schemaReady = true;
}

/** For tests. */
export function resetSchemaFlag(): void {
  schemaReady = false;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
}

function isTimestamp(value: string | null): value is string {
  return value !== null && value.length <= 40 && Number.isFinite(Date.parse(value));
}

export function chunkText(text: string, size = CHUNK_CHARS): string[] {
  if (text.length === 0) return [''];
  const parts: string[] = [];
  if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('Invalid chunk size');
  for (let i = 0; i < text.length;) {
    let end = Math.min(i + size, text.length);
    // Each row is encoded as UTF-8 separately. A UTF-16 pair split across rows
    // becomes two replacement characters and silently damages restored files.
    const last = text.charCodeAt(end - 1);
    const next = text.charCodeAt(end);
    if (last >= 0xd800 && last <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) end += size === 1 ? 1 : -1;
    parts.push(text.slice(i, end));
    i = end;
  }
  return parts;
}

// Read version and payload from one SQLite snapshot. Two separate SELECTs
// could otherwise label newer chunks with an older timestamp during a save.
async function readItem(db: D1Database, owner: string, kind: string, id: string) {
  const { results } = await db.prepare(`
    SELECT items.updated_at, items.deleted, items.chunks AS count, chunks.n, chunks.data
    FROM items LEFT JOIN chunks USING (owner, kind, id)
    WHERE items.owner = ? AND items.kind = ? AND items.id = ? ORDER BY chunks.n
  `).bind(owner, kind, id).all<{ updated_at: string; deleted: number; count: number; n: number | null; data: string | null }>();
  const row = results[0];
  if (!row) return null;
  if (row.deleted === 1) return { updatedAt: row.updated_at, deleted: true, data: '', chunks: 0 };
  if (results.length !== row.count || results.some((part, i) => part.n !== i || part.data === null)) {
    throw Error('Incomplete sync item');
  }
  return { updatedAt: row.updated_at, deleted: false, data: results.map(part => part.data).join(''), chunks: row.count };
}

export async function handleSync(request: Request, env: SyncEnv, fetcher: typeof fetch = fetch, now: () => string = () => new Date().toISOString()): Promise<Response> {
  const access = await checkAccess(request, env, fetcher);
  if (!access.ok) return json({ error: access.message }, access.status);
  const owner = access.owner;
  const url = new URL(request.url);
  const db = env.DB;
  await ensureSchema(db);

  if (url.pathname === '/api/sync/manifest' && request.method === 'GET') {
    const { results } = await db.prepare("SELECT kind, id, updated_at, deleted FROM items WHERE owner = ? AND kind != 'studio3'").bind(owner).all<{ kind: string; id: string; updated_at: string; deleted: number }>();
    return json({ items: results.map((row) => ({ kind: row.kind, id: row.id, updatedAt: row.updated_at, deleted: row.deleted === 1 })) });
  }

  if (url.pathname === '/api/sync/studio3' && request.method === 'GET') {
    const { results } = await db.prepare(`
      SELECT i.id, i.updated_at, substr(c.data, 1, 1024) AS prefix FROM items i
      LEFT JOIN chunks c ON i.owner=c.owner AND i.kind=c.kind AND i.id=c.id AND c.n=0
      WHERE i.owner=? AND i.kind='studio3' AND i.deleted=0 ORDER BY i.updated_at DESC, i.id
    `).bind(owner).all<{ id: string; updated_at: string; prefix: string | null }>();
    const copies = results.map(row => studio3Header(row.prefix ?? '', row.id, row.updated_at)).filter(Boolean);
    return json({ copies, unreadable: results.length - copies.length });
  }

  if (url.pathname === '/api/sync/item') {
    const kind = url.searchParams.get('kind') ?? '';
    const id = url.searchParams.get('id') ?? '';
    if (!KIND_SET.has(kind) || !ID_PATTERN.test(id)) return json({ error: 'Bad kind or id.' }, 400);

    if (request.method === 'GET') {
      const item = await readItem(db, owner, kind, id);
      if (!item) return json({ error: 'Not found.' }, 404);
      return new Response(item.data, {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-sync-updated-at': item.updatedAt, 'x-sync-deleted': item.deleted ? '1' : '0' },
      });
    }

    if (request.method === 'PUT') {
      const updatedAt = url.searchParams.get('updatedAt');
      if (!isTimestamp(updatedAt)) return json({ error: 'Bad updatedAt.' }, 400);
      const serverTime = now();
      if (Date.parse(updatedAt) > Date.parse(serverTime) + MAX_CLOCK_AHEAD_MS)
        return json({ error: 'Check the device clock and retry sync.', code: 'clock_ahead', serverTime }, 422);
      const deleted = url.searchParams.get('deleted') === '1';
      // The workspace settings, the language and the unit exist once and are never deleted.
      if (deleted && kind === 'settings' && ['workspace', 'language', 'unit'].includes(id)) return json({ error: 'This item cannot be deleted.' }, 400);
      const body = deleted ? '' : await request.text();
      if (body.length > MAX_BODY_CHARS) return json({ error: 'Too large.' }, 413);
      if (kind === 'studio3') {
        // A project copy is append-only. Compare-and-swap in the D1 batch
        // also guards against two callers creating the same UUID concurrently.
        if (deleted || request.headers.get('x-sync-expected') !== 'absent')
          return json({ error: 'Create a new project copy.' }, 409);
        if (!(await validStudio3Copy(body, id, updatedAt)))
          return json({ error: 'Invalid Studio 3 project copy.', code: 'invalid_project' }, 422);
      }
      if (!deleted && kind === 'studio2') {
        const project = parseStudio2Revision(body, id, updatedAt);
        if (!project) return json({ error: 'Invalid Studio 2 project or mismatched revision.', code: 'invalid_project' }, 422);
        // An older open tab can still send the full local file. Reject the
        // entire write so the server never changes the contents of a revision.
        const { doc } = project.snapshot;
        if ([doc, doc.otherSide].some(page => record(page) && (page.photo != null || page.photoPreview != null || page.photoThumb != null))) {
          return json({ error: 'Garment photos stay on this device. Reload Studio and retry sync.', code: 'garment_photo' }, 422);
        }
      }

      const existing = await db.prepare('SELECT updated_at FROM items WHERE owner = ? AND kind = ? AND id = ?').bind(owner, kind, id).first<{ updated_at: string }>();
      const expected = request.headers.get('x-sync-expected');
      if (expected !== null && expected !== (existing?.updated_at ?? 'absent')) {
        return json({ error: 'The server revision changed.' }, 409);
      }
      if (existing && Date.parse(existing.updated_at) > Date.parse(updatedAt)) {
        return json({ error: 'The server has a newer version.', current: existing.updated_at }, 409);
      }

      // Never reuse a revision for another payload, even for older clients.
      // An identical retry is safe after the first connection dropped.
      if (existing && Date.parse(existing.updated_at) === Date.parse(updatedAt)) {
        const item = await readItem(db, owner, kind, id);
        if (!item || item.updatedAt !== updatedAt || item.deleted !== deleted || item.data !== body) {
          return json({ error: 'This timestamp belongs to another revision.' }, 409);
        }
        return json({ ok: true, updatedAt, chunks: item.chunks });
      }

      const parts = deleted ? [] : chunkText(body);
      // D1 executes a batch as one transaction. Recheck the revision *inside* the
      // batch. A concurrent change violates the NOT NULL constraint on chunks and
      // rolls the entire batch back, including every chunk of a large file.
      const revision = existing?.updated_at ?? 'absent';
      const compareAndSwap = db.prepare(`
        INSERT INTO items (owner, kind, id, updated_at, deleted, chunks)
        VALUES (?, ?, ?, ?, ?, CASE WHEN
          COALESCE((SELECT updated_at FROM items WHERE owner = ? AND kind = ? AND id = ?), 'absent') = ?
          THEN ? ELSE NULL END)
        ON CONFLICT (owner, kind, id) DO UPDATE SET
          updated_at = excluded.updated_at, deleted = excluded.deleted, chunks = excluded.chunks
      `.trim()).bind(owner, kind, id, updatedAt, deleted ? 1 : 0, owner, kind, id, revision, parts.length);
      try {
        await db.batch([
          compareAndSwap,
          db.prepare('DELETE FROM chunks WHERE owner = ? AND kind = ? AND id = ?').bind(owner, kind, id),
          ...parts.map((part, n) => db.prepare('INSERT INTO chunks (owner, kind, id, n, data) VALUES (?, ?, ?, ?, ?)').bind(owner, kind, id, n, part)),
        ]);
      } catch (error) {
        if (error instanceof Error && error.message.includes('NOT NULL constraint failed: items.chunks')) {
          return json({ error: 'The server revision changed.' }, 409);
        }
        throw error;
      }
      return json({ ok: true, updatedAt, chunks: parts.length });
    }
  }

  return json({ error: 'Not found.' }, 404);
}
