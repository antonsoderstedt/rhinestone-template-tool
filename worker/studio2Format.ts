import { validNewKind } from '../src/lib/rhinestone-engine/garment/wardrobeModels';

/** The old prototype already called its second experiment "studio-2". Keep that identifier read-only. */
export const STUDIO2_VERSION = 'rhinestone-studio-2.0';

export type Fields = Record<string, unknown>;
export interface Studio2Project {
  version: typeof STUDIO2_VERSION;
  doc: Fields & { name: string; objects: Fields[] };
  assets: Record<string, string>;
  fav: string[];
}

/** One self-contained document. Local history and thumbnails are device-specific. */
export interface Studio2Design {
  designId: string;
  revision: number;
  revisionId: string;
  updatedAt: string;
  snapshot: Studio2Project;
}

export const record = (v: unknown): v is Fields => typeof v === 'object' && !!v && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,160}$/i.test(v);
export const colour = (v: unknown): v is string => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v);
const size = (v: unknown) => typeof v === 'string' && /^SS(6|8|10|12|16|20)$/.test(v);
const dimension = (v: unknown): v is number => typeof v === 'number' && v > 0 && v <= 1600;
export const image = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;
export const side = (v: unknown): v is Fields & { objects: Fields[] } => record(v) && Array.isArray(v.objects)
  && Number.isFinite(v.dx) && Number.isFinite(v.dy) && dimension(v.w) && dimension(v.h)
  && v.w >= 1 && v.h >= 1;

function validStone(v: unknown) {
  return Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1])
    && (v[2] == null || colour(v[2])) && (v[3] == null || size(v[3]))
    && (v[4] == null || (typeof v[4] === 'number' && v[4] > 0 && v[4] <= 30));
}

// Layer selection is by id within the active side. Each editable compound also
// has its own list, which must be unambiguous when the original layers reopen.
function uniqueLayerIds(items: unknown[]): boolean {
  const seen = new Set<string>();
  for (const layer of items) {
    if (!record(layer) || !id(layer.id) || seen.has(layer.id)) return false;
    seen.add(layer.id);
  }
  return true;
}

/** Shared checks before accepting a file, sync item or backup. The editor also checks geometry,
 * catalogue references and decoded image dimensions before replacing the current design. */
export function isStudio2Project(value: unknown): value is Studio2Project {
  if (!record(value) || value.version !== STUDIO2_VERSION || !record(value.assets) ||
      !Array.isArray(value.fav) || !value.fav.every(key => typeof key === 'string')) return false;
  const { doc, assets } = value;
  if (!side(doc) || typeof doc.name !== 'string' || !colour(doc.bg) || !colour(doc.tone) ||
      typeof doc.side !== 'string' || !['front','back'].includes(doc.side) ||
      typeof doc.kind !== 'string' || (!['blank','jeans','tee','hoodie'].includes(doc.kind) &&
        !(typeof doc.model === 'string' && validNewKind(doc.model, doc.kind)))) return false;
  if (Object.entries(assets).some(([key, url]) => !id(key) || typeof url !== 'string' || !image.test(url))) return false;
  if (doc.objects.length > 10_000 || !uniqueLayerIds(doc.objects)) return false;
  const layers = [...doc.objects];
  if (doc.otherSide != null) {
    if (!side(doc.otherSide) || doc.otherSide.objects.length + layers.length > 10_000 ||
        !uniqueLayerIds(doc.otherSide.objects)) return false;
    layers.push(...doc.otherSide.objects);
  }
  const photos = new Set<unknown>();
  for (const page of [doc, doc.otherSide]) {
    if (!record(page)) continue;
    if (record(page.prod4) && record(page.prod4.holes) &&
        !Object.values(page.prod4.holes).every(record)) return false;
    if (page.photo == null) continue;
    if (!id(page.photo) || !Object.hasOwn(assets, page.photo) ||
        typeof page.photoW !== 'number' || !Number.isFinite(page.photoW) || page.photoW < 50 || page.photoW > 3500 ||
        !/^data:image\/(jpeg|png);base64,/.test(String(assets[page.photo]))) return false;
    photos.add(assets[page.photo]);
  }
  for (let i = 0; i < layers.length; i++) {
    const o = layers[i];
    if (layers.length > 10_000 || !record(o) || !id(o.id) || !colour(o.color) || !size(o.ss) ||
        !dimension(o.w) || !dimension(o.h) || ![o.x,o.y,o.a,o.gap].every(Number.isFinite) || Number(o.gap) < 0.5 ||
        typeof o.type !== 'string' || !['text','image','motif','stroke','shape'].includes(o.type)) return false;
    if (o.sources != null) {
      if (!record(o.sources) || !Array.isArray(o.sources.items) || o.sources.items.length + layers.length > 10_000 ||
          !uniqueLayerIds(o.sources.items)) return false;
      layers.push(...o.sources.items);
    }
    // A garment photo cannot double as automatically synced artwork, even through an alias.
    if (o.image != null && (!id(o.image) || !Object.hasOwn(assets, o.image) || photos.has(assets[o.image]))) return false;
    if (o.type === 'stroke' && (!Array.isArray(o.pts) || o.pts.length > 300_000 || !o.pts.every(validStone))) return false;
    if (o.type === 'text' && (typeof o.text !== 'string' || ![o.arc,o.tracking].every(Number.isFinite))) return false;
  }
  return true;
}

export function isStudio2Design(value: unknown): value is Studio2Design {
  return record(value) && id(value.designId) && id(value.revisionId) &&
    Number.isSafeInteger(value.revision) && Number(value.revision) > 0 &&
    typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt)) &&
    isStudio2Project(value.snapshot);
}

/** The URL, manifest and body must identify the very same revision.
 * Keep this parser independent of the V1 engine and browser APIs. */
export function parseStudio2Revision(data: string, id: unknown, updatedAt: unknown): Studio2Design | null {
  try {
    const body: unknown = JSON.parse(data);
    return isStudio2Design(body) && body.designId === id && body.updatedAt === updatedAt ? body : null;
  } catch {
    return null;
  }
}

/** Backups must still preserve valid revisions stored before garment photos became local-only. */
export function validStudio2Revision(data: string, id: unknown, updatedAt: unknown): boolean {
  return parseStudio2Revision(data, id, updatedAt) !== null;
}
