import { beforeEach, describe, expect, it } from 'vitest';
import { handleSync, resetSchemaFlag } from '../worker/sync';
import { STUDIO2_VERSION, validStudio2Revision } from '../worker/studio2Format';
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

  it.each(['front', 'back'])('blocks legacy garment photos on the %s before writing, while allowing JPEG artwork', async face => {
    const { db, written } = fakeDb();
    const updatedAt = '2026-11-24T10:00:00.000Z';
    const send = (body: string) => handleSync(put('kind=studio2&id=design&' + T, body), env(db), fetch, () => updatedAt);
    const page = { dx: 0, dy: 0, w: 200, h: 150, objects: [] };
    const doc = {
      ...page, name: 'Test', kind: 'tee', side: 'front', bg: '#191b32', tone: '#eeeeee', otherSide: page,
      objects: [{ id: 'one', type: 'image', image: 'art', x: 2, y: 1, w: 30, h: 30, a: 0, gap: 1, color: '#123456', ss: 'SS10' }],
    };
    const assets = { art: 'data:image/jpeg;base64,QUJD' };
    const project = {
      designId: 'design', revision: 3, revisionId: 'rev3', updatedAt,
      snapshot: { version: STUDIO2_VERSION, doc, assets, fav: [] },
    };
    const legacy = structuredClone(project);
    Object.assign(legacy.snapshot.assets, { shirt: 'data:image/jpeg;base64,REVG' });
    Object.assign(face === 'front' ? legacy.snapshot.doc : legacy.snapshot.doc.otherSide, { photo: 'shirt', photoW: 180 });
    const body = JSON.stringify(legacy);
    // The backup reader must continue to accept previously stored revisions.
    expect(validStudio2Revision(body, project.designId, updatedAt)).toBe(true);
    const blocked = await send(body);
    expect(blocked.status).toBe(422);
    expect(await blocked.json()).toMatchObject({ code: 'garment_photo' });
    expect(written.some(q => q.startsWith('INSERT') || q.startsWith('DELETE'))).toBe(false);
    const allowed = await send(JSON.stringify(project));
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toMatchObject({ updatedAt, chunks: 1 });
    expect(written).toContain('INSERT INTO chunks');
  });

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

  it('rejects a time more than five minutes ahead without changing a revision or its payload', async () => {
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
    expect(ahead.status).toBe(422);
    expect(await ahead.json()).toMatchObject({ code: 'clock_ahead', serverTime: serverNow() });
    await handleSync(put('kind=template&id=b&updatedAt=2026-11-24T10:04:00.000Z', 'x'), env(db), fetch, serverNow); // four minutes ahead: left alone
    expect(stored.map((v) => v[3])).toEqual(['2026-11-24T10:04:00.000Z']);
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
