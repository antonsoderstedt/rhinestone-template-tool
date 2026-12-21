// Standalone, cron-only Worker. No request handler, routes, public host or app credentials.
import { dumpDatabase, KEEP_BACKUPS } from './backup';
import type { D1Database } from './types';

export interface Archive {
  put(key: string, value: string): Promise<void>;
  get(key: string): Promise<string | null>;
  list(options: { prefix: string }): Promise<{ keys: { name: string }[]; list_complete: boolean }>;
  delete(key: string): Promise<void>;
}
interface Env { DB: D1Database; ARCHIVE: Archive }

const confirmation = /^ok\/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.sql$/;

// A single project can exceed KV's 25 MiB value limit. Six million UTF-16
// units are at most 18 MB of UTF-8. Never split the two halves of a character.
export function* sqlParts(sql: string, bytes: number) {
  if (bytes <= 25 * 1024 * 1024) {
    yield sql;
    return;
  }
  for (let from = 0; from < sql.length;) {
    let to = Math.min(from + 6_000_000, sql.length);
    if (to < sql.length && /[\uD800-\uDBFF]/.test(sql[to - 1])) to--;
    yield sql.slice(from, to);
    from = to;
  }
}

const partKey = (name: string, i: number) => 'sql/' + name + (i ? '.part' + i : '');

export async function saveSnapshot({ DB, ARCHIVE }: Env, scheduledTime: number) {
  const { sql, tables, rows } = await dumpDatabase(DB, ['items', 'chunks']);
  if (!rows) throw Error('Missing sync data');
  const payload = new TextEncoder().encode(sql);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', payload));
  const sha256 = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
  const name = new Date(scheduledTime).toISOString() + '-' + crypto.randomUUID() + '.sql';
  let parts = 0;
  for (const piece of sqlParts(sql, payload.length)) {
    const key = partKey(name, parts++);
    await ARCHIVE.put(key, piece);
    if (await ARCHIVE.get(key) !== piece) throw Error('Backup readback failed');
  }
  const metadata = { sha256, bytes: payload.length, rows, tables, parts };
  const receipt = JSON.stringify(metadata);
  await ARCHIVE.put('ok/' + name, receipt);
  if (await ARCHIVE.get('ok/' + name) !== receipt) throw Error('Backup confirmation failed');

  // KV is eventually consistent. Never rotate on a partial listing or a
  // missing acknowledgement. Unconfirmed files never count toward retention.
  const list = await ARCHIVE.list({ prefix: 'ok/' });
  if (list.list_complete) {
    const keys = list.keys.map(k => k.name).filter(k => confirmation.test(k)).sort().reverse();
    if (keys.includes('ok/' + name)) {
      for (const expired of keys.slice(KEEP_BACKUPS)) {
        const old = await ARCHIVE.get(expired);
        if (!old) continue;
        const count = JSON.parse(old).parts ?? 1;
        if (!Number.isInteger(count) || count < 1 || count > 100) throw Error('Invalid part count');
        await ARCHIVE.delete(expired);
        for (let i = 0; i < count; i++) await ARCHIVE.delete(partKey(expired.slice(3), i));
      }
    }
  }
  return { name, ...metadata };
}

const nightlyBackup = {
  async scheduled(event: { scheduledTime: number; cron: string }, env: Env) {
    const { bytes, tables, rows } = await saveSnapshot(env, event.scheduledTime);
    console.log('Verified D1 snapshot', { bytes, tables, rows });
  },
};

export default nightlyBackup;
