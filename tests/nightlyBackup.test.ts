import { createHash } from 'node:crypto';
import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { restorableSql, statementsOf } from '../scripts/d1-restore-sql.mjs';
import worker, { saveSnapshot, sqlParts } from '../worker/nightlyBackup';
import type { D1Database } from '../worker/types';

// Model failed KV reads and partial listings without touching a real archive.
class Archive {
  objects = new Map<string, string>();
  deleted: string[] = [];
  corruptPrefix?: string;
  complete = true;

  async put(key: string, value: string) {
    this.objects.set(key, value);
  }
  async get(key: string) {
    if (this.corruptPrefix && key.startsWith(this.corruptPrefix)) return 'truncated';
    return this.objects.get(key) ?? null;
  }
  async list({ prefix }: { prefix: string }) {
    const names = [...this.objects.keys()].filter(name => name.startsWith(prefix)).sort();
    return { keys: names.map(name => ({ name })), list_complete: this.complete };
  }
  async delete(key: string) {
    this.deleted.push(key);
    this.objects.delete(key);
  }
}

const start = Date.parse('2026-01-01T03:17:00.000Z');
const day = 86_400_000;
let runtime: Miniflare;
let source: D1Database;
let copy: D1Database;

beforeAll(async () => {
  runtime = new Miniflare({
    modules: true, script: 'export default { scheduled() {} }',
    d1Databases: { DB: 'nightly-source', COPY: 'nightly-restore' },
  });
  source = await runtime.getD1Database('DB') as unknown as D1Database;
  copy = await runtime.getD1Database('COPY') as unknown as D1Database;
  await source.batch([
    source.prepare('CREATE TABLE items (owner TEXT, kind TEXT, id TEXT, updated_at TEXT, deleted INTEGER, chunks INTEGER)'),
    source.prepare('CREATE TABLE chunks (owner TEXT, kind TEXT, id TEXT, n INTEGER, data TEXT)'),
    source.prepare('CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT)'),
    source.prepare('CREATE INDEX events_data ON events(data)'),
  ]);
  await source.batch([
    source.prepare("INSERT INTO items VALUES ('test', 'template', 'a', '2025-12-01T01:00:00Z', 0, 2)"),
    source.prepare("INSERT INTO chunks VALUES ('test', 'template', 'a', 0, ?)").bind('💎'.repeat(18_000)),
    source.prepare("INSERT INTO chunks VALUES ('test', 'template', 'a', 1, ?)").bind("it's;\nÅäö"),
    source.prepare("INSERT INTO events VALUES (1, 'kept'), (42, 'removed')"),
    source.prepare('DELETE FROM events WHERE id = 42'),
  ]);
});

afterAll(async () => { await runtime.dispose(); });

it('has no public handler and restores the scheduled SQL with its row data, index and sequence', async () => {
  expect(worker).not.toHaveProperty('fetch');
  const archive = new Archive();
  await worker.scheduled({ scheduledTime: start, cron: '17 3 * * *' }, { DB: source, ARCHIVE: archive });
  const sqlKey = [...archive.objects.keys()].find(key => key.startsWith('sql/'))!;
  expect(sqlKey).toMatch(/^sql\/2026-01-01T03:17:00\.000Z-[a-f0-9-]{36}\.sql$/);
  const sql = archive.objects.get(sqlKey)!;
  const receipt = archive.objects.get(sqlKey.replace('sql/', 'ok/'))!;
  expect(JSON.parse(receipt)).toMatchObject({
    sha256: createHash('sha256').update(sql).digest('hex'),
    bytes: Buffer.byteLength(sql), tables: 3, rows: 4,
  });
  for (const statement of statementsOf(restorableSql(sql))) await copy.prepare(statement).run();
  for (const table of ['items', 'chunks', 'events', 'sqlite_sequence']) {
    const query = 'SELECT * FROM ' + table + ' ORDER BY rowid';
    expect((await copy.prepare(query).all()).results).toEqual((await source.prepare(query).all()).results);
  }
  expect(await copy.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='events_data'").first())
    .toEqual({ name: 'events_data' });
  await copy.prepare("INSERT INTO events(data) VALUES ('next')").run();
  expect(await copy.prepare('SELECT MAX(id) AS id FROM events').first()).toEqual({ id: 43 });
}, 30_000);

async function fullArchive() {
  const archive = new Archive();
  for (let i = 0; i < 20; i++) await saveSnapshot({ DB: source, ARCHIVE: archive }, start + i * day);
  expect(archive.deleted).toEqual([]);
  expect(archive.objects.size).toBe(40);
  return archive;
}

it('keeps the newest 20 confirmed pairs, preserving unrelated keys and unconfirmed SQL', async () => {
  const archive = await fullArchive();
  const oldest = [...archive.objects.keys()].filter(key => key.includes(new Date(start).toISOString()));
  expect(oldest).toHaveLength(2);
  const untouched = ['ok/notes', 'sql/2024-01-01T00:00:00.000Z-baaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.sql', 'other/key'];
  for (const key of untouched) await archive.put(key, 'untouched');
  await saveSnapshot({ DB: source, ARCHIVE: archive }, start + 20 * day);
  expect(archive.deleted.sort()).toEqual(oldest.sort());
  for (const key of untouched) expect(archive.objects.get(key)).toBe('untouched');
  expect(archive.objects.size).toBe(40 + untouched.length);
}, 30_000);

it('does not overwrite a snapshot when the same scheduled time is retried', async () => {
  const archive = new Archive();
  await saveSnapshot({ DB: source, ARCHIVE: archive }, start);
  const first = new Map(archive.objects);
  await saveSnapshot({ DB: source, ARCHIVE: archive }, start);
  expect(archive.objects.size).toBe(4);
  for (const [key, value] of first) expect(archive.objects.get(key)).toBe(value);
});

it('rejects a corrupt SQL readback before acknowledging or rotating anything', async () => {
  const archive = await fullArchive();
  const previous = new Map(archive.objects);
  archive.corruptPrefix = 'sql/';
  await expect(saveSnapshot({ DB: source, ARCHIVE: archive }, start + 20 * day)).rejects.toThrow();
  expect(archive.deleted).toEqual([]);
  expect([...archive.objects.keys()].filter(key => key.startsWith('ok/'))).toHaveLength(20);
  for (const [key, value] of previous) expect(archive.objects.get(key)).toBe(value);
}, 30_000);

it.each(['partial listing', 'corrupt confirmation'])('never rotates on a %s', async fault => {
  const archive = await fullArchive();
  if (fault === 'partial listing') archive.complete = false;
  else archive.corruptPrefix = 'ok/';
  const upload = saveSnapshot({ DB: source, ARCHIVE: archive }, start + 20 * day);
  if (fault === 'partial listing') await upload;
  else await expect(upload).rejects.toThrow('Backup confirmation failed');
  expect(archive.deleted).toEqual([]);
  expect(archive.objects.size).toBe(42);
}, 30_000);

it('round trips a snapshot over 25 MiB even with a surrogate pair at a part boundary', () => {
  const text = 'a'.repeat(5_999_999) + '💎' + 'å'.repeat(10_500_000);
  const pieces = [...sqlParts(text, Buffer.byteLength(text))];
  expect(pieces.length).toBeGreaterThan(1);
  for (const piece of pieces) expect(Buffer.byteLength(piece)).toBeLessThan(25 * 1024 * 1024);
  expect(pieces.map(p => Buffer.from(p).toString()).join('') === text).toBe(true);
});
