import { measured } from '../../../studio2/wardrobe';
import { type Garment, type GarmentLabel, type GarmentPhoto } from '../preview/ground';
import { moveToModel, parseProject, type Project } from '../project';
import { checkedPlacement } from '../changeGuard';
import { keyOf } from '../storage';

export type OwnGarment = Garment & { label: GarmentLabel; measurement: { w: number; h: number } };
export type GarmentRecord = { key: string; changed: number; garment: OwnGarment };
const database = 'studio3.wardrobe.v1';
const store = 'garments';

// Keep the same image, size, colour, contour and byte limits as a project.
// Only known fields can travel in the wardrobe, never arbitrary layers or keys.
export function readOwnGarment(value: unknown): OwnGarment {
  try {
    const g = parseProject(
      JSON.stringify({
        format: 'studio3.1',
        garment: value,
        name: '',
        layers: [],
      })
    ).garment;
    if (typeof g.model !== 'string' || !g.label || !measured(g.measurement)) throw Error();
    const copy = (p: GarmentPhoto) => ({ src: p.src, aspect: p.aspect, w: p.w, h: p.h, points: p.points });
    return {
      model: g.model,
      size: g.size,
      side: g.side,
      tone: g.tone,
      ...(g.tintPhotos && { tintPhotos: true }),
      label: g.label,
      measurement: { w: g.measurement.w, h: g.measurement.h },
      ...(g.photo && { photo: g.photo }),
      ...(g.photos && {
        photos: {
          ...(g.photos.front && { front: copy(g.photos.front) }),
          ...(g.photos.back && { back: copy(g.photos.back) }),
        },
      }),
    };
  } catch {
    throw Error('Kontrollera plaggets namn, storlek, mått och eventuella foton.');
  }
}

export function garmentWithLabel(
  g: Garment,
  label: GarmentLabel,
  measurement: OwnGarment['measurement'],
  reverse?: OwnGarment['measurement']
) {
  const photos = { ...g.photos };
  for (const side of ['front', 'back'] as const) {
    const shot = photos[side];
    if (shot) photos[side] = { ...shot, ...(reverse && side !== g.side ? reverse : measurement) };
  }
  return readOwnGarment({
    ...g,
    label: { brand: label.brand.trim(), name: label.name.trim(), size: label.size.trim() },
    measurement: reverse && photos[g.side] && !(photos.front && photos.back) ? reverse : measurement,
    photos: Object.keys(photos).length ? photos : undefined,
  });
}

export function applyGarment(p: Project, value: OwnGarment) {
  const garment = { ...readOwnGarment(value), side: p.garment.side };
  return checkedPlacement(p, moveToModel(p, garment));
}

// Separate database: old tabs never need to release or migrate a project's draft store.
async function transact<T>(mode: IDBTransactionMode, run: (table: IDBObjectStore) => T) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      tx.onabort = () => reject(tx.error ?? Error('Plaggen kunde inte sparas.'));
      try {
        const result = run(tx.objectStore(store));
        tx.oncomplete = () => resolve(result);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally {
    db.close();
  }
}

// Isolate damaged local records. An imported profile still has to validate in full.
export function readableGarments(rows: GarmentRecord[]) {
  const items: GarmentRecord[] = [];
  for (const row of rows) {
    if (!row || typeof row.key !== 'string' || !row.key || !Number.isFinite(row.changed)) continue;
    try {
      items.push({ key: row.key, changed: row.changed, garment: readOwnGarment(row.garment) });
    } catch {
      // Leave this row untouched so the user can still recover the original.
    }
  }
  const count = rows.length - items.length;
  const warning = !count ? '' : count === 1
    ? 'Ett sparat plagg kunde inte läsas. Det finns kvar lokalt men följer inte med i profilfilen.'
    : count + ' sparade plagg kunde inte läsas. De finns kvar lokalt men följer inte med i profilfilen.';
  return { items: items.sort((a, b) => b.changed - a.changed), warning };
}

export async function listOwnGarments() {
  return readableGarments((await transact('readonly', (table) => table.getAll())).result);
}

// Add separate copies. Importing a file never replaces a garment or changes any project.
export async function saveOwnGarments(items: OwnGarment[]) {
  const rows = items.map((garment, index) => ({
    key: keyOf(),
    changed: Date.now() - index,
    garment: readOwnGarment(garment),
  }));
  await transact('readwrite', (table) => {
    for (const row of rows) table.add(row);
  });
  return rows;
}

export async function deleteOwnGarment(key: string) {
  await transact('readwrite', (table) => table.delete(key));
}
