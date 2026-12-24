import { writeStorageItem } from '../lib/storageQuota';
import { models, dimensions, placements, sizes } from '../../studio2/wardrobe';

export interface Layout {
  model: string;
  size: string;
  side: 'front' | 'back';
  zone: string;
  htv: string;
  placement: string;
  stone: string;
  vinylWidth: number;
  direction: 'right' | 'below' | 'left' | 'above' | 'free';
  gap: number;
  // x,y offset the assembly from the zone centre. rx,ry are the relative centres in free mode.
  x: number;
  y: number;
  rx: number;
  ry: number;
  // The measured print area is independent of the illustrated garment's size.
  width: number;
  height: number;
}
export type SavedLayout = Layout & { id: string; updatedAt: string; name: string; version: string };

export function emptyLayout(): Layout {
  return {
    model: 'tee',
    size: 'M',
    side: 'front',
    zone: 'mid',
    htv: '',
    placement: '',
    stone: '',
    vinylWidth: 0,
    direction: 'right',
    gap: 8,
    x: 0,
    y: 0,
    rx: 0,
    ry: 0,
    width: 0,
    height: 0,
  };
}

const storageKey = 'rt-combined-placements-v1';
export function readLayout(raw: unknown): SavedLayout | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as SavedLayout;
  const {
    id,
    updatedAt,
    name,
    version = '',
    model,
    size,
    side,
    zone,
    htv,
    placement,
    stone,
    vinylWidth,
    direction,
    gap,
    x,
    y,
    rx,
    ry,
    width,
    height,
  } = p;
  if (
    ![id, name, version, updatedAt, model, size, side, zone, htv, placement, stone, direction].every(
      (value) => typeof value === 'string' && value.length <= 250,
    )
  )
    return null;
  if (
    !/^[a-zA-Z0-9-]{1,80}$/.test(id) ||
    !name.trim() ||
    name.length > 100 ||
    !Number.isFinite(Date.parse(updatedAt)) ||
    !Object.hasOwn(models, model) ||
    !['front', 'back'].includes(side) ||
    !['right', 'below', 'left', 'above', 'free'].includes(direction) ||
    ![gap, x, y, rx, ry, width, height, vinylWidth].every((n) => Number.isFinite(n) && Math.abs(n) <= 2500) ||
    gap < 0 ||
    width < 0 ||
    height < 0 ||
    vinylWidth < 0
  )
    return null;
  if (
    !Object.hasOwn(sizes(model), size) ||
    (version && !/^(?:[0-9a-f]{1,8}-){4}(?:front|back)$/.test(version))
  )
    return null;
  const dim = dimensions(model, size, side);
  if (!Object.hasOwn(placements(model, side === 'back', dim.w, dim.h), zone)) return null;
  return {
    id,
    updatedAt,
    name,
    version,
    model,
    size,
    side,
    zone,
    htv,
    placement,
    stone,
    vinylWidth,
    direction,
    gap,
    x,
    y,
    rx,
    ry,
    width,
    height,
  };
}

export function loadLayoutsStrict(): SavedLayout[] {
  const data: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  if (!Array.isArray(data)) throw Error('Invalid placement list');
  return data.map((entry) => {
    const layout = readLayout(entry);
    if (!layout) throw Error('Invalid placement');
    return layout;
  });
}
export function readLayouts() {
  try {
    return loadLayoutsStrict();
  } catch {
    return [];
  }
}

// Saved placements are immutable. Keep previous versions and report conflicting backups.
export function storeLayout(layout: SavedLayout): 'saved' | 'same' | 'failed' {
  try {
    const record = readLayout(layout);
    if (!record) return 'failed';
    const all = loadLayoutsStrict();
    const prev = all.find((p) => p.id === record.id);
    if (prev) return JSON.stringify(prev) === JSON.stringify(record) ? 'same' : 'failed';
    if (writeStorageItem(localStorage, storageKey, JSON.stringify([record, ...all])) !== 'ok')
      return 'failed';
    return loadLayoutsStrict().some((p) => JSON.stringify(p) === JSON.stringify(record)) ? 'saved' : 'failed';
  } catch {
    return 'failed';
  }
}
