import { parseRhinestoneProject, type SavedStone } from '@/src/lib/rhinestone-engine/project/projectFormat';

/** The old prototype already called its second experiment "studio-2". Keep that identifier read-only. */
export const STUDIO2_VERSION = 'rhinestone-studio-2.0';

type Fields = Record<string, unknown>;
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

const record = (v: unknown): v is Fields => typeof v === 'object' && !!v && !Array.isArray(v);
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,160}$/i.test(v);
const colour = (v: unknown): v is string => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v);
const size = (v: unknown) => typeof v === 'string' && /^SS(6|8|10|12|16|20)$/.test(v);
const dimension = (v: unknown): v is number => typeof v === 'number' && v > 0 && v <= 1600;
const image = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;
const side = (v: unknown): v is Fields & { objects: Fields[] } => record(v) && Array.isArray(v.objects)
  && Number.isFinite(v.dx) && Number.isFinite(v.dy) && dimension(v.w) && dimension(v.h)
  && v.w >= 1 && v.h >= 1;

function validStone(v: unknown) {
  return Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1])
    && (v[2] == null || colour(v[2])) && (v[3] == null || size(v[3]))
    && (v[4] == null || (typeof v[4] === 'number' && v[4] > 0 && v[4] <= 30));
}

/** Shared checks before accepting a file, sync item or backup. The editor also checks geometry,
 * catalogue references and decoded image dimensions before replacing the current design. */
export function isStudio2Project(value: unknown): value is Studio2Project {
  if (!record(value) || value.version !== STUDIO2_VERSION || !record(value.assets) ||
      !Array.isArray(value.fav) || !value.fav.every(key => typeof key === 'string')) return false;
  const { doc, assets } = value;
  if (!side(doc) || typeof doc.name !== 'string' || !colour(doc.bg) || !colour(doc.tone) ||
      typeof doc.side !== 'string' || !['front','back'].includes(doc.side) ||
      typeof doc.kind !== 'string' || !['jeans','tee','hoodie'].includes(doc.kind)) return false;
  if (Object.entries(assets).some(([key, url]) => !id(key) || typeof url !== 'string' || !image.test(url))) return false;
  if (doc.photo != null && (!id(doc.photo) || !Object.hasOwn(assets, doc.photo) ||
      typeof doc.photoW !== 'number' || doc.photoW < 50 || doc.photoW > 3500 ||
      !String(assets[doc.photo]).startsWith('data:image/jpeg;base64,'))) return false;
  if (doc.objects.length > 10_000) return false;
  const layers = [...doc.objects];
  if (doc.otherSide != null) {
    if (!side(doc.otherSide) || doc.otherSide.objects.length + layers.length > 10_000) return false;
    layers.push(...doc.otherSide.objects);
  }
  for (let i = 0; i < layers.length; i++) {
    const o = layers[i];
    if (layers.length > 10_000 || !record(o) || !id(o.id) || !colour(o.color) || !size(o.ss) ||
        !dimension(o.w) || !dimension(o.h) || ![o.x,o.y,o.a,o.gap].every(Number.isFinite) || Number(o.gap) < 0.5 ||
        typeof o.type !== 'string' || !['text','image','motif','stroke','shape'].includes(o.type)) return false;
    if (o.sources != null) {
      if (!record(o.sources) || !Array.isArray(o.sources.items) || o.sources.items.length + layers.length > 10_000) return false;
      layers.push(...o.sources.items);
    }
    if (o.image != null && (!id(o.image) || !Object.hasOwn(assets, o.image))) return false;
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

/** Convert the stored physical holes into editable exact-point layers, without running a different
 * generator or resampling the stones. Never treat a generator-only design as an empty sheet. */
export function migrateStudio2V1(input: unknown): Studio2Project {
  const old = parseRhinestoneProject(JSON.stringify(input));
  const parts: Fields[] = [];
  const groups = new Map<string,string>();
  let width = 1, height = 1;
  function add(name: string, stones: SavedStone[], dx: number, dy: number, locked = false, hidden = false, groupId?: string) {
    if (!stones.length) return;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const stone of stones) {
      const r = stone.holeDiameterMm / 2;
      left = Math.min(left, stone.x - r);
      right = Math.max(right, stone.x + r);
      top = Math.min(top, stone.y - r);
      bottom = Math.max(bottom, stone.y + r);
    }
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    const w = right - left, h = bottom - top;
    width = Math.max(width, 2 * Math.abs(cx + dx) + w);
    height = Math.max(height, 2 * Math.abs(cy + dy) + h);
    const pts = stones.map(s => [
      (s.x - cx) / w, (s.y - cy) / h,
      s.stoneColour ?? old.designStoneColour ?? (colour(s.color) ? s.color : '#f3f4f8'),
      s.stoneSize, s.holeDiameterMm,
    ]);
    if (groupId && !groups.has(groupId)) groups.set(groupId, 'g' + groups.size);
    parts.push({
      id: 'v1part' + parts.length, type: 'stroke', name, x: cx + dx, y: cy + dy, w, h, a: 0,
      ss: stones[0].stoneSize, color: pts[0][2], gap: 0.5, original: true, exact4: true, pts,
      locked, hidden, ...(groupId ? { group: groups.get(groupId) } : {}),
    });
  }
  const active = old.editableState?.stones ?? (old.generatorState.generatorId === 'manual-editor' ? old.generatorState.stones : null);
  if (!active) throw Error('generator');
  for (const p of old.parts ?? []) add(p.name, p.stones, p.offsetX, p.offsetY, p.locked, p.hidden, p.groupId);
  add(old.editableState?.editingPart?.name ?? old.projectName, active, old.workingOffset?.x ?? 0, old.workingOffset?.y ?? 0);
  if (!parts.length) throw Error('generator');
  const copy = {
    version: STUDIO2_VERSION, fav: [], assets: {},
    doc: {
      name: old.projectName, objects: parts, kind: 'tee', tone: '#eeeae2', side: 'front', bg: '#191b32',
      dx: 0, dy: 0, w: Math.min(1600, Math.ceil(width)), h: Math.min(1600, Math.ceil(height)),
    },
  };
  if (!isStudio2Project(copy)) throw Error('invalid');
  return copy;
}

export function readStudio2Project(input: unknown): Studio2Project {
  if (!record(input)) throw Error('invalid');
  const project = record(input.snapshot) && record(input.snapshot.project) ? input.snapshot.project : input;
  if (project.schemaVersion === 1) return migrateStudio2V1(project);
  if (typeof project.version !== 'string' || !['studio-2', 'studio-4', 'studio-5', STUDIO2_VERSION].includes(project.version)) throw Error('version');
  const copy = {
    version: STUDIO2_VERSION,
    doc: project.doc,
    fav: project.fav ?? [],
    assets: project.assets ?? {},
  };
  if (!isStudio2Project(copy)) throw Error('invalid');
  const result = structuredClone(copy);
  // Physical approval belongs to the tested machine. Keep measured diameters for the next test cut.
  const materials = result.doc.prod4;
  if (record(materials) && record(materials.holes)) {
    for (const hole of Object.values(materials.holes)) {
      if (!record(hole)) throw Error('invalid');
      hole.approved = false;
      hole.confirmation = null;
    }
  }
  return result;
}
