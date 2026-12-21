#!/usr/bin/env node
// Read-only against Cloudflare. Replay the latest *confirmed* SQL in a disposable local D1.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Miniflare } from 'miniflare';
import { restorableSql, statementsOf } from './d1-restore-sql.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const save = args.includes('--save');
const suffix = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.sql$/;
const selected = args.find(arg => suffix.test(arg));
if (args.length !== Number(save) + Number(!!selected)) throw Error('Expected [--save] [snapshot name]');
process.umask(0o077);

function wrangler(...params) {
  try {
    return execFileSync(join(root, 'node_modules/.bin/wrangler'), ['kv', ...params], {
      cwd: root, maxBuffer: 26 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    throw Error('KV read failed. Check Wrangler sign-in, account and namespace.');
  }
}

async function verify() {
  const spaces = JSON.parse(wrangler('namespace', 'list').toString()).filter(x => x.title === 'rhinestone-studio-nightly');
  if (spaces.length !== 1) throw Error('Expected one dedicated backup namespace');
  const remote = ['--remote', '--namespace-id', spaces[0].id];
  const files = JSON.parse(wrangler('key', 'list', '--prefix', 'ok/', ...remote).toString())
    .map(k => k.name.slice(3)).filter(name => suffix.test(name)).sort();
  const name = selected ?? files.at(-1);
  if (!name || !files.includes(name)) throw Error('No matching confirmed snapshot available');
  const receipt = JSON.parse(wrangler('key', 'get', 'ok/' + name, ...remote).toString());
  const count = receipt.parts ?? 1;
  if (!Number.isInteger(count) || count < 1 || count > 100) throw Error('Invalid part count');
  const sql = Buffer.concat(Array.from({ length: count }, (_, i) =>
    wrangler('key', 'get', 'sql/' + name + (i ? '.part' + i : ''), ...remote)));
  if (sql.length !== receipt.bytes || createHash('sha256').update(sql).digest('hex') !== receipt.sha256) {
    throw Error('Snapshot size or checksum mismatch');
  }
  const runtime = new Miniflare({ modules: true, script: 'export default { scheduled() {} }',
    d1Databases: { COPY: 'nightly-restore' } });
  try {
    const db = await runtime.getD1Database('COPY');
    const statements = statementsOf(restorableSql(sql.toString('utf8')));
    for (let i = 0; i < statements.length; i += 32) {
      await db.batch(statements.slice(i, i + 32).map(s => db.prepare(s)));
    }
    const { results } = await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB '_cf*' AND name NOT GLOB 'sqlite_*'").all();
    const tables = results.map(row => row.name);
    if (!tables.includes('items') || !tables.includes('chunks') || tables.length !== receipt.tables) throw Error('Table mismatch');
    let rows = 0;
    for (const table of tables) {
      const { total } = await db.prepare('SELECT COUNT(*) AS total FROM "' + table.replaceAll('"', '""') + '"').first();
      rows += total;
    }
    if (rows !== receipt.rows || (await db.prepare('PRAGMA quick_check').first()).quick_check !== 'ok' ||
        (await db.prepare('PRAGMA foreign_key_check').all()).results.length) throw Error('Restore integrity check failed');
    if (save) {
      const dir = join(root, 'backups', 'nightly');
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      writeFileSync(join(dir, name), sql, { flag: 'wx', mode: 0o600 });
    }
    console.log(JSON.stringify({ name, confirmed: files.length, bytes: sql.length, tables: tables.length, rows,
      checksum: 'ok', localRestore: 'ok', saved: save }));
  } finally {
    await runtime.dispose();
  }
  if (!selected && Date.now() - Date.parse(name.slice(0, 24)) > 26 * 60 * 60 * 1000) {
    throw Error('The latest confirmed backup is older than 26 hours');
  }
}

verify().catch(error => {
  // Underlying SQL exceptions can contain private text. Keep logs free of row data.
  console.error(error.message.startsWith('D1_') ? 'Local D1 restore failed' : error.message.slice(0, 100));
  process.exitCode = 1;
});
