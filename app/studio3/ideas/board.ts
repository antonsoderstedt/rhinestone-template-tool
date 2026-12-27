import { fills, shapes } from '../project';
import { pinterestLink } from './pinterest';
import { pinId } from './pinImport';
import { readTechnique, type Technique } from './techniques';

export type EntryFields = {
  name: string;
  group: string;
  tags: string;
  favorite?: boolean;
  prompt?: string;
  pin?: string;
  technique?: Technique;
};
export type Reference = Omit<EntryFields, 'tags' | 'favorite'> & {
  id: string;
  changed: number;
  thumbnail: string;
  tags: string[];
  favorite: boolean;
};
const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const thumbnailOK = (v: string) =>
  v.length <= 600000 && /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(v);
export function boardEntry(fields: EntryFields, thumbnail: string): Reference {
  const name = fields.name.trim().slice(0, 100),
    group = fields.group.trim().slice(0, 60) || 'Mina bilder';
  if (!name) throw Error('Ge bilden ett namn.');
  const pin = fields.pin ? pinterestLink(fields.pin) : undefined;
  if (fields.pin && !pin) throw Error('Ange en giltig Pinterest-länk till en pin eller tavla.');
  if (!thumbnailOK(thumbnail)) throw Error('Kunde inte skapa en lokal miniatyr.');
  const tags: string[] = [];
  for (const tag of fields.tags.split(',').map((t) => t.trim().slice(0, 48))) {
    if (tag && tags.length < 16 && !tags.some((other) => fold(other) === fold(tag))) tags.push(tag);
  }
  return {
    id: crypto.randomUUID(),
    changed: Date.now(),
    name,
    group,
    tags,
    thumbnail,
    favorite: fields.favorite === true,
    ...(fields.prompt && { prompt: fields.prompt.trim().slice(0, 600) }),
    ...(pin && { pin }),
    ...(fields.technique && { technique: readTechnique(fields.technique) }),
  };
}

export function filterBoard(entries: Reference[], query: string, group: string, favorites: boolean) {
  const terms = fold(query).trim().split(/\s+/);
  return entries.filter((entry) => {
    if ((group && entry.group !== group) || (favorites && !entry.favorite)) return false;
    const labels = entry.technique ? [fills[entry.technique.style], shapes[entry.technique.shape], 'teknik'] : [];
    const text = fold([entry.name, entry.group, entry.prompt, ...entry.tags, ...labels].join(' '));
    return terms.every((term) => text.includes(term));
  });
}

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(Error('Lokal lagring är avstängd i webbläsaren.'));
      return;
    }
    const request = indexedDB.open('rhinestone-studio3-inspiration', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('cards', { keyPath: 'id' });
      request.result.createObjectStore('files');
    };
    request.onerror = () => reject(request.error);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(Error('Stäng andra flikar med inspiration och försök igen.'));
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
  });
}
// Both records are committed together. Browsing and searching never reads the original files.
async function transaction<T>(
  mode: IDBTransactionMode,
  operation: (cards: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['cards', 'files'], mode);
      tx.onabort = () => reject(tx.error ?? Error('Lagringen avbröts.'));
      try {
        const result = operation(tx.objectStore('cards'), tx.objectStore('files'));
        tx.oncomplete = () => resolve(result.result);
      } catch (e) {
        tx.abort();
        reject(e);
      }
    });
  } finally {
    db.close();
  }
}

function isReference(card: Reference) {
  if (card?.pin !== undefined && (!card.pin || pinterestLink(card.pin) !== card.pin)) return false;
  if (card?.technique !== undefined) {
    try { readTechnique(card.technique); } catch { return false; }
  }
  return (
    card &&
    typeof card.id === 'string' &&
    typeof card.name === 'string' &&
    typeof card.group === 'string' &&
    typeof card.thumbnail === 'string' &&
    thumbnailOK(card.thumbnail) &&
    Array.isArray(card.tags) &&
    card.tags.every((t) => typeof t === 'string') &&
    (!card.prompt || typeof card.prompt === 'string') &&
    Number.isFinite(card.changed)
  );
}
export async function listReferences() {
  const items: Reference[] = await transaction('readonly', (cards) => cards.getAll());
  return items.filter(isReference).sort((a, b) => b.changed - a.changed);
}
function supportedImage(type: string, size: number) {
  return size > 0 && size <= 12 * 1024 ** 2 && ['image/png', 'image/jpeg', 'image/webp'].includes(type);
}
function validateRecord(entry: Reference, file: File) {
  if (
    !isReference(entry) ||
    !entry.id ||
    entry.id.length > 128 ||
    !entry.name.trim() ||
    entry.name.length > 100 ||
    entry.group.length > 60 ||
    entry.tags.length > 16 ||
    entry.tags.some((t) => t.length > 48) ||
    typeof entry.favorite !== 'boolean' ||
    (entry.prompt !== undefined && (typeof entry.prompt !== 'string' || entry.prompt.length > 600)) ||
    !(file instanceof File) ||
    !supportedImage(file.type, file.size)
  )
    throw Error('Välj PNG, JPG eller WebP upp till 12 MB.');
}
// Private WebKit sessions can abort IndexedDB writes containing a File or Blob.
// Read the bytes before opening the transaction so it stays active through add().
async function storedImage(file: File) {
  return { bytes: await file.arrayBuffer(), name: file.name, type: file.type, lastModified: file.lastModified };
}
// Validate every pair before opening the transaction. add() aborts the entire
// import if a new ID collides, including any files already queued.
export async function restoreReferences(entries: { card: Reference; file: File }[]): Promise<void> {
  if (!entries.length) return;
  for (const { card, file } of entries) validateRecord(card, file);
  const originals = await Promise.all(entries.map(({ file }) => storedImage(file)));
  await transaction('readwrite', (cards, files) => {
    let result: IDBRequest<IDBValidKey>;
    for (const [index, { card }] of entries.entries()) {
      files.add(originals[index], card.id);
      result = cards.add(card);
    }
    return result!;
  });
}
export async function saveReference(entry: Reference, file: File) {
  if (!entry.pin) {
    await restoreReferences([{ card: entry, file }]);
    return true;
  }
  validateRecord(entry, file);
  const original = await storedImage(file);
  const pin = pinId(entry.pin);
  // The list on screen may be stale in another tab. Compare and add the
  // original and thumbnail under the same lock.
  let inserted = false;
  await transaction('readwrite', (cards, files) => {
    const request = cards.openCursor();
    request.onsuccess = () => {
      const row = request.result;
      if (row) {
        if (row.value.thumbnail === entry.thumbnail || (pin && pinId(row.value.pin) === pin)) return;
        row.continue();
      } else {
        files.add(original, entry.id);
        cards.add(entry);
        inserted = true;
      }
    };
    return request;
  });
  return inserted;
}
export async function changeReference(entry: Reference) {
  if (!isReference(entry)) throw Error('Bilden kunde inte läsas.');
  const updated = { ...entry, changed: Math.max(Date.now(), entry.changed + 1) };
  await transaction('readwrite', (cards) => {
    const original = cards.get(entry.id);
    original.onsuccess = () => {
      if (original.result?.changed === entry.changed) cards.put(updated);
    };
    return original;
  }).then((record) => {
    if (!record) throw Error('Bilden har tagits bort i en annan flik. Öppna Inspiration igen.');
    if (record.changed !== entry.changed)
      throw Error('Bilden har ändrats i en annan flik. Öppna Inspiration igen för att se den senaste versionen.');
  });
  return updated;
}
export async function originalFile(id: string): Promise<File> {
  const file = await transaction('readonly', (_, files) => files.get(id));
  if (file instanceof File) return file; // Existing originals in the same store.
  if (
    file?.bytes instanceof ArrayBuffer &&
    supportedImage(file.type, file.bytes.byteLength) &&
    typeof file.name === 'string' &&
    Number.isFinite(file.lastModified)
  )
    return new File([file.bytes], file.name, { type: file.type, lastModified: file.lastModified });
  throw Error('Bilden finns inte längre kvar i den här webbläsaren.');
}
export async function deleteReference({id,changed}: Reference) {
  const record = await transaction('readwrite', (cards, files) => {
    const original = cards.get(id);
    original.onsuccess = () => {
      if (original.result?.changed === changed) {
        files.delete(id);
        cards.delete(id);
      }
    };
    return original;
  });
  if (!record || record.changed !== changed)
    throw Error('Bilden har ändrats eller tagits bort i en annan flik. Öppna Inspiration igen.');
}
export function boardError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'QuotaExceededError') return 'Lagringen är full. Frigör utrymme och försök igen.';
    return 'Webbläsaren kunde inte öppna den lokala lagringen. Kontrollera webbplatsens behörigheter.';
  }
  return error instanceof Error ? error.message : 'Bilden kunde inte sparas i den här webbläsaren.';
}
