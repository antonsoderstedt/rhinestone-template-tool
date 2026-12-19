import { beforeEach, describe, expect, it } from 'vitest';
import { handleSync, resetSchemaFlag } from '../worker/sync';
import type { D1Database, D1PreparedStatement } from '../worker/types';

/** Just enough of a database for the routes under test: it records what is written and finds nothing. */
function fakeDb() {
  const written: string[] = [];
  const statement = (query: string): D1PreparedStatement => {
    const self: D1PreparedStatement = {
      bind: () => self,
      run: async () => undefined,
      all: async () => ({ results: [] }),
      first: async () => null,
    };
    (self as unknown as { query: string }).query = query;
    return self;
  };
  const db: D1Database = {
    prepare: (query) => statement(query),
    batch: async (statements) => { written.push(...statements.map((s) => (s as unknown as { query: string }).query.split(' ').slice(0, 3).join(' '))); return []; },
  };
  return { db, written };
}

const env = (db: D1Database) => ({ DB: db, ALLOW_UNAUTHENTICATED: 'true' });
const put = (qs: string, body = '') => new Request(`https://x/api/sync/item?${qs}`, { method: 'PUT', body });
const T = 'updatedAt=2026-11-24T10:00:00.000Z';

describe('sync API rules', () => {
  beforeEach(() => resetSchemaFlag());

  it('refuses to delete the settings, the language or the unit, and writes nothing', async () => {
    for (const id of ['workspace', 'language', 'unit']) {
      const { db, written } = fakeDb();
      const response = await handleSync(put(`kind=settings&id=${id}&${T}&deleted=1`), env(db));
      expect(response.status, id).toBe(400);
      expect(written.some((q) => q.startsWith('INSERT') || q.startsWith('DELETE')), id).toBe(false);
    }
  });

  it('still lets a calibration choice, or anything else, be deleted', async () => {
    const { db, written } = fakeDb();
    expect((await handleSync(put(`kind=settings&id=active-calibration&${T}&deleted=1`), env(db))).status).toBe(200);
    expect((await handleSync(put(`kind=template&id=t1&${T}&deleted=1`), env(db))).status).toBe(200);
    expect(written.some((q) => q.startsWith('INSERT INTO items'))).toBe(true);
  });

  it('refuses unknown kinds, bad ids and bad times', async () => {
    const { db } = fakeDb();
    expect((await handleSync(put(`kind=evil&id=x&${T}`, 'x'), env(db))).status).toBe(400);
    expect((await handleSync(put(`kind=template&id=a%20b&${T}`, 'x'), env(db))).status).toBe(400);
    expect((await handleSync(put('kind=template&id=t1&updatedAt=yesterday', 'x'), env(db))).status).toBe(400);
  });

  it('refuses everything without an Access token unless it is the local test setup', async () => {
    const { db } = fakeDb();
    const response = await handleSync(new Request('https://x/api/sync/manifest'), { DB: db, TEAM_DOMAIN: 'https://t.cloudflareaccess.com', POLICY_AUD: 'a' });
    expect(response.status).toBe(403);
  });

  it('does not let a clock that runs ahead win every conflict: a time more than five minutes ahead becomes the server time', async () => {
    const stored: unknown[][] = [];
    const statement = (query: string): D1PreparedStatement => {
      let values: unknown[] = [];
      const self: D1PreparedStatement = { bind: (...v) => { values = v; return self; }, run: async () => undefined, all: async () => ({ results: [] }), first: async () => null };
      (self as unknown as { query: string; values: () => unknown[] }).query = query;
      (self as unknown as { values: () => unknown[] }).values = () => values;
      return self;
    };
    const db: D1Database = { prepare: statement, batch: async (list) => { for (const s of list) { const x = s as unknown as { query: string; values: () => unknown[] }; if (x.query.startsWith('INSERT INTO items')) stored.push(x.values()); } return []; } };
    const serverNow = () => '2026-11-24T10:00:00.000Z';
    const ahead = await handleSync(put('kind=template&id=a&updatedAt=2030-01-01T00:00:00.000Z', 'x'), env(db), fetch, serverNow);
    expect(((await ahead.json()) as { updatedAt: string }).updatedAt).toBe('2026-11-24T10:00:00.000Z');
    await handleSync(put('kind=template&id=b&updatedAt=2026-11-24T10:04:00.000Z', 'x'), env(db), fetch, serverNow); // four minutes ahead: left alone
    expect(stored.map((v) => v[3])).toEqual(['2026-11-24T10:00:00.000Z', '2026-11-24T10:04:00.000Z']);
  });
});

it('rejects uploads based on a superseded manifest before changing any chunks',async()=>{
  resetSchemaFlag();
  const {db,written}=fakeDb();
  const request = put('kind=template&id=a&'+T,'abc');
  request.headers.set('x-sync-expected','2026-11-24T05:00:00.000Z');
  expect((await handleSync(request,env(db))).status).toBe(409);
  expect(written.some(s=>s.startsWith('DELETE'))).toBe(false);
});
