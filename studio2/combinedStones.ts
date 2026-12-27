// Only a deliberate handoff of a checked cut plan writes this local cache.
// No photos, source artwork, approval controls or automatic workspace sync.
export interface CombinedStones {
  id: string;
  token: string;
  name: string;
  side: 'front' | 'back';
  approved: boolean;
  selection: boolean;
  points: { x: number; y: number; d: number; ss: string; color: string; id: string }[];
  dx: number;
  dy: number;
  w: number;
  h: number;
  files: { name: string; svg: string }[];
  updatedAt: number;
  machineToken?: string;
  guide?: string;
  guideEn?: string;
  model?: string;
  size?: string;
  zone?: string;
}

const storeName = 'stones';
const cacheName = 'rhinestone-combine';

function open(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name);
    req.onupgradeneeded = () => {
      if (name === cacheName) req.result.createObjectStore(storeName, { keyPath: 'id' });
      else req.transaction!.abort(); // Never initialise an empty Studio database.
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('Databasen används i ett annat fönster.'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// The cache accepts only the static hole sheets produced by the Studio writer.
// Count every physical hole and reject unexpected markup before packaging files.
export function checkedSheets(files: CombinedStones['files'], expected: number) {
  if (!Array.isArray(files) || !files.length) return false;
  let holes = 0;
  for (const f of files) {
    if (!f || typeof f.name !== 'string' || /[\\/]/.test(f.name) || !f.name.endsWith('.svg') ||
        typeof f.svg !== 'string' || !f.svg.trimEnd().endsWith('</svg>')) return false;
    const body = f.svg.replace(/^<\?xml version="1\.0" encoding="UTF-8"\?>\s*/, '');
    if (!body.startsWith('<svg') || /<(?!\/?(?:svg|title|desc|g|circle)(?:\s|>))|\s(?:on[\w-]+|href|xlink:href|style|transform)\s*=|url\s*\(/i.test(body)) return false;
    const count = body.match(/<circle\s/g)?.length ?? 0;
    if (!count) return false;
    holes += count;
  }
  return holes === expected;
}

function valid(item: CombinedStones) {
  return (
    item &&
    typeof item.id === 'string' &&
    typeof item.token === 'string' &&
    typeof item.name === 'string' &&
    ['front', 'back'].includes(item.side) &&
    typeof item.approved === 'boolean' &&
    typeof item.selection === 'boolean' &&
    [item.updatedAt, item.dx, item.dy, item.w, item.h].every(Number.isFinite) &&
    item.w > 0 &&
    item.h > 0 &&
    Array.isArray(item.points) &&
    item.points.length > 0 &&
    item.points.length <= 150000 &&
    item.points.every(
      (p) =>
        p &&
        [p.x, p.y, p.d].every(Number.isFinite) &&
        p.d > 0 &&
        p.d <= 30 &&
        /^#[0-9a-f]{6}$/i.test(p.color) &&
        /^SS\d+$/.test(p.ss) &&
        typeof p.id === 'string'
    ) &&
    checkedSheets(item.files, item.points.length) &&
    ((!item.machineToken && !item.approved) ||
      (!!item.machineToken && item.machineToken === localStorage.getItem('rhinestone-calibration-machine-token')))
  );
}

async function current(items: CombinedStones[]): Promise<CombinedStones[]> {
  if (!items.length) return [];
  const db = await open('rhinestone-studio-2');
  try {
    const store = db.transaction('projects').objectStore('projects');
    const rows = await Promise.all(items.map((item) => request(store.get(item.id))));
    return items.filter((item, i) => rows[i]?.token === item.token);
  } finally {
    db.close();
  }
}

export async function writeCombinedStones(item: CombinedStones) {
  if (!valid(item) || !(await current([item])).length) throw Error('Stenprojektet behöver kontrolleras på nytt.');
  const db = await open(cacheName);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore(storeName).put(item);
    });
  } finally {
    db.close();
  }
}

async function readCache(id?: string): Promise<CombinedStones[]> {
  try {
    const db = await open(cacheName);
    try {
      const store = db.transaction(storeName).objectStore(storeName);
      const items = id === undefined ? await request(store.getAll()) : [await request(store.get(id))];
      const rows = await current(items.filter(valid));
      return rows.sort((a, b) => b.updatedAt - a.updatedAt);
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function readCombinedStones(id: string): Promise<CombinedStones | null> {
  return (await readCache(id))[0] ?? null;
}

export const listCombinedStones = () => readCache();
