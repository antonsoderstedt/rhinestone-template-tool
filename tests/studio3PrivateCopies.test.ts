import { Miniflare } from 'miniflare';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createProject, layerBase, parseProject, restoredProject } from '../app/studio3/project';
import { defaultPattern } from '../src/lib/rhinestone-engine/studio3/curved';
import { defaultRepeat } from '../src/lib/rhinestone-engine/studio3/repeat';
import { initialDesign } from '../app/studio3/alphabets/data';
import { makeLayout } from '../app/studio3/parts/data';
import { parametric } from '../app/studio3/crystal/free/brief';
import { listPrivateCopies, openPrivateCopy, savePrivateCopy } from '../app/studio3/profile/privateStorage';
import { restorableSql, statementsOf } from '../scripts/d1-restore-sql.mjs';
import { saveSnapshot, type Archive } from '../worker/nightlyBackup';
import { handleSync, resetSchemaFlag } from '../worker/sync';
import { studio3Checksum, validStudio3Copy, type Studio3Copy } from '../worker/studio3Format';
import type { D1Database } from '../worker/types';

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SYNC_ENABLED', '1');
  vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetSchemaFlag();
});

it('keeps recoverable files within the byte limit and does not split a surrogate pair', () => {
  const p = { ...createProject(), name: 'A', padding: '' };
  p.padding = 'a'.repeat(24_999_999 - JSON.stringify(p).length);
  expect(restoredProject(p).name).toBe('A');
  p.padding = 'ä'.repeat(Math.floor(p.padding.length / 2));
  expect(restoredProject(p).name).toBe('A');
  p.padding = '';
  p.name = 'A'.repeat(53) + '💎';
  expect(restoredProject(p).name).toBe('A'.repeat(53) + ' · återställd');
});
function detailedProject() {
  const p = createProject();
  p.garment.measurement = { w: 490, h: 980 };
  p.garment.label = { name: 'Mina jeans', brand: 'Studio', size: '32' };
  p.curved = defaultPattern;
  p.panels = makeLayout(p.garment);
  p.registration = { gap: 2, sources: [{ designId: 'htv-1', updatedAt: '2026-01-01T00:00:00Z',
    fingerprint: '123-789', zone: 'full-back', side: 'back', ids: ['l3'] }] };
  const dots = [{ x: 3, y: 0, d: 2.4, ss: 'SS6', color: '#ecaace' }];
  p.layers.push(
    layerBase('dots', 'Mönsterdel', { dots, id: 'l5', repeat: defaultRepeat() }),
    layerBase('dots', 'Bokstäver', { dots, id: 'l6', letterDesign: initialDesign }),
    layerBase('dots', 'Ritat', { dots, id: 'l7', protection: { seams: true, pockets: true, mm: 2 },
      punch: { x: 0, y: 0, reach: 1, disks: [{ x: 0, y: 0, d: 1 }] },
      drawing: { tool: 'free', points: [{ x: 3, y: 2 }], guards: [{ x: 4, y: 7, r: 10 }],
        smoothing: 65, bend: 25, rows: 2, flank: 1, edge: 6, radius: 3, heart: false } }),
    layerBase('dots', 'Ringar', { dots, id: 'l8', pattern: { part: parametric('radial'),
      frame: { x: 1, y: 2, w: 45, h: 75 }, sizes: ['SS6'], seed: 2, extra: 1, fade: 'none',
      budget: 345, mirror: false, mask: [], layout: { centreStone: true, ringStep: 5 } } }),
  );
  return p;
}

it('saves a private copy, verifies the readback and restores a nightly snapshot to a different D1', async () => {
  const runtime = new Miniflare({ modules: true, script: 'export default { scheduled() {} }',
    d1Databases: { DB: 'studio3-private', COPY: 'studio3-restore' } });
  try {
    const db = await runtime.getD1Database('DB') as unknown as D1Database;
    const restore = await runtime.getD1Database('COPY') as unknown as D1Database;
    const env = { DB: db, ALLOW_UNAUTHENTICATED: 'true' };
    const fetcher = vi.fn(async (url: string, init?: RequestInit) =>
      handleSync(new Request('https://private.example' + url, init), env));
    vi.stubGlobal('fetch', fetcher);

    const p = detailedProject();
    p.name = "Åsa's ; 💎 شمس";
    p.layers.push(layerBase('dots', 'Färdig', { id: 'l100', hidden: true, dots: Array.from({ length: 7500 },
      (_, i) => ({ x: i % 100, y: Math.floor(i / 100), d: 2.4, ss: 'SS6', color: '#ffffff' })) }));
    const copy = await savePrivateCopy(p);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [url, put] = fetcher.mock.calls[0];
    expect(url).not.toContain(p.name);
    expect(put).toMatchObject({ method: 'PUT', cache: 'no-store', credentials: 'same-origin',
      redirect: 'error', mode: 'same-origin', headers: { 'X-Sync-Expected': 'absent' } });
    expect(await listPrivateCopies()).toEqual({ copies: [copy], unreadable: 0 });
    expect(await (await fetcher('/api/sync/manifest')).json()).toEqual({ items: [] });
    expect((await fetcher(url, put)).status).toBe(409);
    expect((await fetcher(url + '&deleted=1', put)).status).toBe(409);
    expect(await db.prepare('SELECT chunks FROM items').first()).toEqual({ chunks: 2 });

    const saved = new Map<string, string>();
    const archive: Archive = {
      async put(k, v) { saved.set(k, v); }, async get(k) { return saved.get(k) ?? null; },
      async list() { return { list_complete: false, keys: [] }; }, async delete() { throw Error(); },
    };
    const receipt = await saveSnapshot({ DB: db, ARCHIVE: archive }, Date.now());
    for (const sql of statementsOf(restorableSql(saved.get('sql/' + receipt.name)!))) {
      await restore.prepare(sql).run();
    }
    env.DB = restore;
    expect(await listPrivateCopies()).toEqual({ copies: [copy], unreadable: 0 });
    expect(await openPrivateCopy(copy)).toEqual({ ...p, name: p.name + ' · återställd' });

    // Compare the data, not just the header and number of chunks.
    await restore.prepare("UPDATE chunks SET data=replace(data, '#ffffff','#cccccc') WHERE n=1").run();
    await expect(openPrivateCopy(copy)).rejects.toThrow('verifiera');
    await expect(saveSnapshot({ DB: restore, ARCHIVE: archive }, Date.now())).rejects.toThrow('Studio 3');
    expect(saved.size).toBe(2);
    await restore.prepare("UPDATE items SET owner='someone-else'").run();
    expect(await listPrivateCopies()).toEqual({ copies: [], unreadable: 0 });
    await expect(openPrivateCopy(copy)).rejects.toThrow();
  } finally {
    await runtime.dispose();
  }
}, 60_000);

it('refuses unknown nested fields on both sides even when file import preserves them', async () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  for (const target of [
    ['layers', 0], ['layers', 1, 'rings', 0, 1], ['garment'], ['garment', 'measurement'],
    ['layers', 4, 'dots', 0], ['layers', 4, 'repeat', 'guide', 1],
    ['layers', 6, 'drawing', 'guards', 0], ['layers', 7, 'pattern', 'frame'],
    ['registration', 'sources', 0], ['panels', 'marks', 0],
  ]) {
    const p = detailedProject();
    const section = target.reduce<unknown>((a, key) => (a as Record<string, unknown>)[key], p);
    Object.assign(section as object, { attachment: 'sample-document', sources: ['private.example'] });
    const raw = JSON.stringify(p);
    const local = parseProject(raw);
    await expect(savePrivateCopy(local)).rejects.toThrow('Spara projektfil');
    const copy = { id: crypto.randomUUID(), name: p.name, updatedAt: new Date().toISOString(), sha256: await studio3Checksum(raw) };
    const body = JSON.stringify(copy) + '\n' + raw;
    expect(await validStudio3Copy(body, copy.id, copy.updatedAt)).toBe(false);
  }
  expect(fetcher).not.toHaveBeenCalled();
});

it('stops embedded photos, attachments and unrecognised files before sending any request', async () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  const p = createProject();
  const src = 'data:image/png;base64,QUJD';
  const file = { ...p, garment: { ...p.garment, photo: src } };
  expect(parseProject(JSON.stringify(file))).toEqual(file);
  await expect(savePrivateCopy(file)).rejects.toThrow('Spara projektfil');
  for (const side of ['front', 'back']) {
    const garment = { ...p.garment, photos: { [side]: { src, aspect: 1, w: 100, h: 100, points: [] } } };
    await expect(savePrivateCopy({ ...p, garment })).rejects.toThrow('Spara projektfil');
  }
  await expect(savePrivateCopy(Object.assign({}, p, { sources: ['https://private.example'] }))).rejects.toThrow();
  await expect(savePrivateCopy({ ...p, name: 'z'.repeat(73) })).rejects.toThrow();
  for (const origin of ['http://localhost:3031', 'http://127.0.0.1:3033', 'http://private.example']) {
    vi.stubGlobal('location', new URL(origin));
    await expect(listPrivateCopies()).rejects.toThrow('privata webbstudion');
  }
  vi.stubGlobal('location', new URL('https://private.example'));
  vi.stubEnv('NEXT_PUBLIC_SYNC_ENABLED', '0');
  await expect(savePrivateCopy(p)).rejects.toThrow('privata webbstudion');
  await expect(listPrivateCopies()).rejects.toThrow('privata webbstudion');
  expect(fetcher).not.toHaveBeenCalled();
});

it('requires Access, validates the envelope and rejects legacy clients sending photographs', async () => {
  const DB = { prepare: vi.fn(), batch: vi.fn() } as unknown as D1Database;
  const protectedEnv = { DB, TEAM_DOMAIN: 'https://t.cloudflareaccess.com', POLICY_AUD: 'a' };
  const listing = new Request('https://private.example/api/sync/studio3');
  expect((await handleSync(listing, protectedEnv)).status).toBe(403);
  const p = createProject();
  const header: Studio3Copy = { name: p.name, id: crypto.randomUUID(), updatedAt: new Date().toISOString(), sha256: '' };
  for (const bad of [
    { ...p, garment: { ...p.garment, photo: 'data:image/png;base64,QUJD' } },
    { ...p, garment: { ...p.garment, photos: { back: {} } } },
    { ...p, name: 'Wrong name' }, { ...p, layers: [p.layers[0], p.layers[0]] },
    { ...p, format: 'studio2' }, { ...p, name: p.name, profile: {} },
  ]) {
    const raw = JSON.stringify(bad);
    const url = 'https://private.example/api/sync/item?kind=studio3&id=' + header.id + '&updatedAt=' + header.updatedAt;
    const body = JSON.stringify({ ...header, sha256: await studio3Checksum(raw) }) + '\n' + raw;
    const put = () => new Request(url, { method: 'PUT', headers: { 'X-Sync-Expected': 'absent' }, body });
    expect((await handleSync(put(), protectedEnv)).status).toBe(403);
    expect((await handleSync(put(), { DB, ALLOW_UNAUTHENTICATED: 'true' })).status).toBe(422);
  }
  expect(DB.batch).toHaveBeenCalledTimes(1); // Schema only
});

it('does not report success for a login, a damaged readback, or a malformed list', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response('ok'))
    .mockResolvedValueOnce(new Response('<html>Logga in</html>'))
    .mockResolvedValueOnce(Response.json({ copies: [{ name: 'copy' }], unreadable: 0 }));
  vi.stubGlobal('fetch', fetcher);
  await expect(savePrivateCopy(createProject())).rejects.toThrow('verifiera');
  await expect(listPrivateCopies()).rejects.toThrow('inloggningen');
});
