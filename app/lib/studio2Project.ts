import { parseRhinestoneProject, type SavedStone } from '@/src/lib/rhinestone-engine/project/projectFormat';
import {
  colour, image, isStudio2Project, record, side, STUDIO2_VERSION,
  type Fields, type Studio2Design, type Studio2Project,
} from '../../worker/studio2Format';

export {
  isStudio2Design, isStudio2Project, STUDIO2_VERSION, type Studio2Design, type Studio2Project,
} from '../../worker/studio2Format';

export function resetApprovals(project: Studio2Project, keepMachine = '') {
  for (const page of [project.doc, project.doc.otherSide]) {
    if (!record(page) || !record(page.prod4) || !record(page.prod4.holes)) continue;
    for (const hole of Object.values(page.prod4.holes)) {
      if (!record(hole)) throw Error('invalid');
      if (keepMachine && hole.machineToken === keepMachine) continue;
      hole.approved = false;
      hole.confirmation = null;
      delete hole.machineToken;
    }
  }
}

/** Automatic transfer uses a neutral work area in place of a local garment photo.
 * Files and user-requested backups retain the full original snapshot. */
export function studio2ForSync(entry: Studio2Design): Studio2Design {
  const copy = structuredClone(entry);
  const { snapshot } = copy;
  const { doc } = snapshot;
  const sides = [doc, doc.otherSide].filter(side);
  const hadPhoto = sides.some(page => !!page.photo);
  const layers = sides.flatMap(page => page.objects);
  const used = new Set<string>();
  for (const layer of layers) {
    if (typeof layer.image === 'string') used.add(layer.image);
    if (record(layer.sources) && Array.isArray(layer.sources.items)) layers.push(...layer.sources.items);
    if (hadPhoto) layer.zone = 'work';
  }
  for (const key of Object.keys(snapshot.assets)) if (!used.has(key)) delete snapshot.assets[key];
  for (const page of sides) {
    for (const key of ['photo', 'photoW', 'photoRatio', 'photoMap5']) delete page[key];
    if (hadPhoto) page.zone = 'work';
  }
  if (hadPhoto) Object.assign(doc, { kind: 'blank', photoExcluded: true, guide: false });
  // Thumbnails belong to the IndexedDB history, including on legacy imports.
  for (const item of [copy, snapshot, ...sides, ...layers] as Fields[]) {
    for (const key of Object.keys(item)) {
      if (/^(photoPreview|photoThumb|preview|thumb)/i.test(key) ||
          (typeof item[key] === 'string' && image.test(item[key]) && !['name', 'text'].includes(key))) delete item[key];
    }
  }
  resetApprovals(snapshot);
  return copy;
}

export function hasStudio2Photo(project: Studio2Project): boolean {
  const { doc } = project;
  return Boolean(doc.photo || (record(doc.otherSide) && doc.otherSide.photo));
}

/** A backup can complete a synced revision without creating an edit. Require the exact
 * projection, so reusing a token can never replace different artwork or another photo. */
export function restoresStudio2Photo(current: Studio2Design, full: Studio2Design): boolean {
  // The editor and older vaults serialize the four snapshot fields in different orders.
  const contents = ({ version, doc, assets, fav }: Studio2Project) => JSON.stringify([version, doc, assets, fav]);
  return current.revisionId === full.revisionId && current.designId === full.designId &&
    current.revision === full.revision && current.updatedAt === full.updatedAt &&
    current.snapshot.doc.photoExcluded === true && !hasStudio2Photo(current.snapshot) &&
    hasStudio2Photo(full.snapshot) &&
    contents(current.snapshot) === contents(studio2ForSync(full).snapshot);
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
  // MOVE_WORKING already translated the saved stone centres. workingOffset
  // is V1 generator state. Only the separate parts store relative centres.
  add(old.editableState?.editingPart?.name ?? old.projectName, active, 0, 0);
  if (!parts.length) throw Error('generator');
  const copy = {
    version: STUDIO2_VERSION, fav: [], assets: {},
    doc: {
      name: old.projectName, objects: parts, kind: 'blank', zone: 'work', tone: '#191b32', side: 'front', bg: '#191b32',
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
  resetApprovals(result);
  return result;
}
