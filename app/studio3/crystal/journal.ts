import { holes, parseProject, type Project } from '../project';
import { destinations, type Plan } from './free/brief';
import { assemble } from '../scene';
import { drawingData } from './free/schema.mjs';
import type { Journey, Step } from './free/session';

export type Turn = { prompt: string; answer: string };
type StoredSketch = {
  expected: Project;
  source: Omit<Journey['source'], 'scene'>;
  steps: Step[];
};
export type Journal = { turns: Turn[]; preview?: StoredSketch; applied?: StoredSketch };
export type Note = { turn?: Turn; preview?: StoredSketch; applied?: StoredSketch };
const name = 'studio3-crystal-journal';
const table = 'projects';

// IndexedDB preserves typed arrays and shared references. Never persist a scene,
// server requests or the undo stack. Rebuild geometry after a deliberate resume.
export function snapshot(expected: Project, { source, steps }: Journey): StoredSketch {
  const { p, id, zone, region } = source;
  return { expected, source: { p, id, zone, region }, steps };
}

function usable({ settings: s, art, trace, keep, seed }: Plan) {
  if (
    !s ||
    !Array.isArray(s.sizes) ||
    !s.sizes.length ||
    s.sizes.length > Object.keys(holes).length ||
    !s.sizes.every((size) => typeof size === 'string' && Object.hasOwn(holes, size)) ||
    !Number.isInteger(s.budget) ||
    s.budget < 1 ||
    s.budget > 12000 ||
    (s.width !== undefined && (!Number.isFinite(s.width) || s.width < 12 || s.width > 1200)) ||
    !Number.isFinite(s.density) ||
    s.density < 0.3 ||
    s.density > 2 ||
    !Number.isFinite(seed) ||
    !Object.hasOwn(destinations, s.target) ||
    !['both', 'left', 'right'].includes(s.hand) ||
    !['current', 'front', 'back', 'both'].includes(s.side) ||
    !['up', 'down', 'none', 'radial'].includes(s.fade) ||
    !['stone', 'hybrid', 'vinyl'].includes(s.material) ||
    ![s.asym, s.protect, s.total].every((flag) => typeof flag === 'boolean') ||
    !/^#[a-f0-9]{6}$/i.test(s.foil)
  )
    return false;
  if (
    trace !== undefined &&
    (!Array.isArray(trace) ||
      trace.length > 40000 ||
      trace.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y)))
  )
    return false;
  if (
    keep !== undefined &&
    (!Array.isArray(keep) ||
      keep.length > 160 ||
      keep.some(
        (l) =>
          !Array.isArray(l.dots) ||
          l.dots.length > 40000 ||
          l.dots.some((d) => !Object.hasOwn(holes, d.ss) || ![d.x, d.y, d.d].every(Number.isFinite))
      ))
  )
    return false;
  if (art === undefined) return true;
  return (
    s.material === 'stone' &&
    s.sizes.length === 1 &&
    [art.widthPx, art.heightPx].every((n) => Number.isInteger(n) && n > 0 && n <= 4096) &&
    art.rgba instanceof Uint8ClampedArray &&
    art.rgba.length === 4 * art.widthPx * art.heightPx
  );
}

export function resumeSketch(row: StoredSketch | undefined, p: Project): Journey | undefined {
  if (!row) return;
  try {
    const { source, steps, expected } = row;
    if (
      !Array.isArray(steps) ||
      !steps.length ||
      steps.length > 12 ||
      steps.some(
        (s) =>
          !drawingData(s.base.drawing) ||
          typeof s.label !== 'string' ||
          typeof s.idea !== 'string' ||
          (s.sourceSide !== undefined && s.sourceSide !== 'front' && s.sourceSide !== 'back') ||
          !usable(s.base) ||
          !Number.isInteger(s.index) ||
          s.index < 0 ||
          s.index > 4 ||
          !['manual', 'picture', 'local', 'curves'].includes(s.engine)
      ) ||
      JSON.stringify(p) !== JSON.stringify(expected)
    )
      return;
    const original = parseProject(JSON.stringify(source.p));
    return { source: { ...source, p: original, scene: assemble(original) }, steps };
  } catch {
    return;
  }
}

export function append(book: Journal, note: Note): Journal {
  const { turn, preview, applied } = note;
  const turns = turn
    ? [{ prompt: turn.prompt.slice(0, 600), answer: turn.answer.slice(0, 1000) }, ...book.turns].slice(0, 32)
    : book.turns;
  return {
    turns,
    preview: applied ? undefined : (preview ?? book.preview),
    applied: applied ?? book.applied,
  };
}

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(table);
    let blocked = false;
    req.onblocked = () => {
      blocked = true;
      reject(Error());
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      if (blocked) req.result.close();
      else resolve(req.result);
    };
  });
}

async function transaction(key: string, note?: Note | 'clear'): Promise<Journal> {
  if (!key) throw Error('Projektet har inte sparats än.');
  const db = await open();
  try {
    return await new Promise<Journal>((resolve, reject) => {
      const tx = db.transaction(table, note ? 'readwrite' : 'readonly');
      const store = tx.objectStore(table);
      let result: Journal = { turns: [] };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error ?? Error());
      if (note === 'clear') {
        store.delete(key);
        return;
      }
      const req = store.get(key);
      req.onsuccess = () => {
        try {
          const book: Journal = req.result ?? result;
          if (
            !Array.isArray(book.turns) ||
            book.turns.length > 32 ||
            book.turns.some((t) => typeof t?.prompt !== 'string' || typeof t?.answer !== 'string')
          )
            throw Error();
          result = note ? append(book, note) : book;
          if (note) store.put(result, key);
        } catch {
          tx.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}

// Finish any write triggered just before the sidebar unmounts before the new
// selection reads it. The transaction itself serializes appends across tabs.
const queues = new Map<string, Promise<Journal>>();
export function journal(key: string, note?: Note | 'clear') {
  const run = () => transaction(key, note);
  const next = queues.get(key)?.then(run, run) ?? run();
  queues.set(key, next);
  const cleanup = () => {
    if (queues.get(key) === next) queues.delete(key);
  };
  next.then(cleanup, cleanup);
  return next;
}
