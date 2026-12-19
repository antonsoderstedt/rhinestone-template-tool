/**
 * The backup into R2 on Miniflare's real D1 and R2 (ADR 0078): the file is made from live data, restored into a second empty database through the same
 * rewrite the restore script uses, and every row has to come back, every long text equal down to the byte.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Miniflare } from 'miniflare';
import worker from '../worker/index';
import { KEEP_BACKUPS, dumpDatabase, runBackup, sqlValue } from '../worker/backup';
import { resetAuditState } from '../worker/audit';
import { resetSchemaFlag } from '../worker/sync';
import { restorableSql, statementsOf } from '../scripts/d1-restore-sql.mjs';
import type { BackupEnv, D1Database, R2Bucket } from '../worker/types';

let mf: Miniflare;
let db: D1Database;
let target: D1Database;
let bucket: R2Bucket & { get(key: string): Promise<{ text(): Promise<string> }> };
let env: BackupEnv;

beforeAll(async () => {
  mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok"); } }', d1Databases: { DB: 'backup-source', COPY: 'backup-target' }, r2Buckets: { BACKUP: 'backup-bucket' } });
  db = (await mf.getD1Database('DB')) as unknown as D1Database;
  target = (await mf.getD1Database('COPY')) as unknown as D1Database;
  bucket = (await mf.getR2Bucket('BACKUP')) as unknown as typeof bucket;
  env = { DB: db, BACKUP: bucket, ALLOW_UNAUTHENTICATED: 'true' };
  resetSchemaFlag();
  resetAuditState();
});
afterAll(async () => {
  await mf.dispose();
});

const call = (path: string, init?: RequestInit, withEnv: BackupEnv = env) => worker.fetch(new Request(`https://x${path}`, init), withEnv);
const longText = (chars: number) => Array.from({ length: Math.ceil(chars / 10) }, (_, i) => String(i).padStart(9, '0') + '|').join('').slice(0, chars);

describe('quoting', () => {
  it('writes text in single quotes with the quotes doubled, numbers as numbers, and nothing as NULL', () => {
    expect(sqlValue("it's")).toBe("'it''s'");
    expect(sqlValue(42)).toBe('42');
    expect(sqlValue(1.5)).toBe('1.5');
    expect(sqlValue(null)).toBe('NULL');
    expect(sqlValue(undefined)).toBe('NULL');
    expect(sqlValue(Number.NaN)).toBe('NULL');
    expect(sqlValue('line\nbreak; and "quotes"')).toBe("'line\nbreak; and \"quotes\"'");
  });
});

describe('the backup of a real database', () => {
  it('does nothing without a bucket, and says so', async () => {
    expect(await runBackup({ DB: db })).toBeNull();
    const response = await call('/api/admin/backups', undefined, { DB: db, ALLOW_UNAUTHENTICATED: 'true' });
    expect(await response.json()).toEqual({ enabled: false, backups: [] });
  });

  it('is written to the bucket, listed, and restores every row and every long text exactly', async () => {
    // data: a long text (three chunks), a text with quotes, a line break and a semicolon, and a deletion
    const t1 = '2026-12-01T10:00:00.000Z';
    const long = longText(650_000);
    expect((await call(`/api/sync/item?kind=template&id=big&updatedAt=${t1}`, { method: 'PUT', body: long })).status).toBe(200);
    const odd = `it's "quoted"; and\na second line, with 'many''quotes'`;
    expect((await call(`/api/sync/item?kind=template&id=odd&updatedAt=${t1}`, { method: 'PUT', body: odd })).status).toBe(200);
    expect((await call(`/api/sync/item?kind=asset&id=gone&updatedAt=${t1}&deleted=1`, { method: 'PUT' })).status).toBe(200);

    const run = await call('/api/admin/backups/run', { method: 'POST' });
    const made = (await run.json()) as { ok: boolean; key: string; bytes: number; tables: number; rows: number };
    expect(made.ok).toBe(true);
    expect(made.key).toMatch(/^backups\/rhinestone-sync-\d{8}T\d{6}Z\.sql$/);
    expect(made.bytes).toBeGreaterThan(650_000);

    const listed = (await (await call('/api/admin/backups')).json()) as { enabled: boolean; backups: Array<{ key: string; bytes: number }> };
    expect(listed.enabled).toBe(true);
    expect(listed.backups[0]!.key).toBe(made.key);

    // restored into an empty database through the same rewrite the restore script uses (long INSERTs are cut into short ones)
    const sql = await (await bucket.get(made.key)).text();
    const restore = restorableSql(sql);
    for (const statement of statementsOf(restore)) await target.prepare(statement).run();

    const tables = ['items', 'chunks'];
    for (const table of tables) {
      const a = await db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all<Record<string, unknown>>();
      const b = await target.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all<Record<string, unknown>>();
      expect(b.results, table).toEqual(a.results);
    }
    const copy = await target.prepare("SELECT group_concat(data, '') AS data FROM (SELECT data FROM chunks WHERE id = 'big' ORDER BY n)").first<{ data: string }>();
    expect(copy!.data).toBe(long);
    const oddCopy = await target.prepare("SELECT data FROM chunks WHERE id = 'odd'").first<{ data: string }>();
    expect(oddCopy!.data).toBe(odd);
  }, 120_000);

  it('dumps the tables with their indexes, and the same database gives the same file', async () => {
    const a = await dumpDatabase(db);
    const b = await dumpDatabase(db);
    expect(a.sql).toBe(b.sql);
    expect(a.tables).toBeGreaterThanOrEqual(2);
    expect(a.sql).toMatch(/CREATE TABLE items/);
    expect(a.rows).toBeGreaterThan(3);
  });

  it(`keeps the newest ${KEEP_BACKUPS} and removes the rest`, async () => {
    // earlier tests made backups at the real time; start from an empty bucket so the fake times below are the only ones
    for (const object of (await bucket.list({ prefix: 'backups/' })).objects) await bucket.delete(object.key);
    for (let i = 0; i < KEEP_BACKUPS + 3; i++) await runBackup(env, `2026-12-02T10:${String(i).padStart(2, '0')}:00.000Z`);
    const { objects } = await bucket.list({ prefix: 'backups/rhinestone-sync-' });
    expect(objects).toHaveLength(KEEP_BACKUPS);
    // the oldest are the ones gone
    expect(objects.map((o) => o.key).sort()[0]).toContain('20261202T1003');
  }, 120_000);

  it('refuses a request without Access, and the backup is in the audit log', async () => {
    const closed = await call('/api/admin/backups', undefined, { DB: db, BACKUP: bucket, TEAM_DOMAIN: 'https://t.cloudflareaccess.com', POLICY_AUD: 'aud' });
    expect(closed.status).toBe(403);
    const audit = (await (await call('/api/admin/audit?limit=20')).json()) as { rows: Array<{ path: string; method: string }> };
    expect(audit.rows.some((r) => r.path === '/api/admin/backups/run' && r.method === 'POST')).toBe(true);
  });
});

it('restores a scheduled snapshot into another D1 and rolls back a later update without changing the source', async () => {
  const values = {
    template: JSON.stringify({ name: "K5's stones", stones: [{ x: 4, y: 1 }] }),
    calibration: JSON.stringify({ name: 'K5', settings: { SS10: 3.42 } }),
    asset: 'a'.repeat(299999) + '💎' + 'b'.repeat(500),
    htv: JSON.stringify({ layers: [{ name: 'A' }] }),
    papercraft: JSON.stringify({ title: 'Box' }),
  };
  const path = (kind: string) => '/api/sync/item?kind=' + kind + '&id=k5-' + kind;
  const before = '2025-01-01T10:00:00.000Z';
  for (const [kind, body] of Object.entries(values)) {
    const saved = await call(path(kind) + '&updatedAt=' + before, { method: 'PUT', body, headers: { 'x-sync-expected': 'absent' } });
    expect(saved.status, kind).toBe(200);
  }
  const previous = new Set((await bucket.list({ prefix: '' })).objects.map(item => item.key));
  await worker.scheduled({}, env);
  const added = (await bucket.list({ prefix: '' })).objects.filter(item => !previous.has(item.key));
  expect(added).toHaveLength(1);
  const snapshot = await (await bucket.get(added[0]!.key)).text();
  const after = '2025-01-01T11:00:00.000Z';
  const save = (revision: string, body: string) => call(path('template') + '&updatedAt=' + after, {
    method: 'PUT', body, headers: { 'x-sync-expected': revision },
  });
  expect((await save(before, 'second revision')).status).toBe(200);
  expect((await save(before, 'stale edit')).status).toBe(409);
  expect(await (await call(path('template'))).text()).toBe('second revision');
  for (const sql of statementsOf(restorableSql(snapshot))) await target.prepare(sql).run();
  const local = { ...env, DB: target };
  for (const [kind, body] of Object.entries(values)) {
    const found = await call(path(kind), undefined, local);
    expect(found.headers.get('x-sync-updated-at'), kind).toBe(before);
    expect((await found.text()) === body, kind).toBe(true);
  }
  expect(await (await call(path('template'))).text()).toBe('second revision');
}, 120_000);
