import type { GarmentId, GarmentSize, SheetPattern, StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { writeStorageItem } from '../lib/storageQuota';

/** Example print rectangles and sleeves in mm. Never treated as standard garment sizing. */
export const AREA_STARTS = [
  { id: 'tote', width: 280, height: 240, sv: 'Tygkasse', en: 'Tote bag' },
  { id: 'tee', width: 290, height: 360, sv: 'T-shirt · fram', en: 'T-shirt · front' },
  { id: 'chest', width: 100, height: 100, sv: 'Brösttryck', en: 'Chest print' },
  { id: 'back', width: 320, height: 420, sv: 'Oversize · rygg', en: 'Oversized · back' },
  { id: 'kids', width: 170, height: 200, sv: 'Barntröja · fram', en: 'Kids’ top · front' },
  { id: 'hoodie', width: 260, height: 160, sv: 'Hoodie · över fickan', en: 'Hoodie · above pocket' },
  { id: 'sleeve', width: 100, height: 390, sv: 'Ärm · avsmalnande', en: 'Tapered sleeve' },
  { id: 'custom', width: 200, height: 200, sv: 'Egen rektangel', en: 'Custom rectangle' },
] as const;

export type AreaId = (typeof AREA_STARTS)[number]['id'];
export interface PlanSettings {
  areaId: AreaId | null;
  garmentId: GarmentId;
  size: GarmentSize;
  zoneId: string;
  ownW: string;
  ownH: string;
  pattern: SheetPattern;
  density: 'dense' | 'standard' | 'airy';
  stoneSize: StoneSizeId;
  sheetW: number;
  sheetH: number;
  offsetX: number;
  offsetY: number;
  seed: number;
  mirrored: boolean;
  turned: boolean;
  quantities: Partial<Record<GarmentSize, number>>;
  copies: number;
}

export type SavedPlan = PlanSettings & { id: string; updatedAt: string; name: string };
export const PLAN_STORAGE_KEY = 'rt-garment-plans-v1';

export function measurement(raw: string, fallback: number): number | null {
  if (!raw.trim()) return fallback;
  if (!/^\d+(?:[.,]\d+)?$/.test(raw.trim())) return null;
  const n = Number(raw.trim().replace(',', '.'));
  return n >= 10 && n <= 2000 ? n : null;
}

function isPlan(value: unknown): value is SavedPlan {
  if (!value || typeof value !== 'object') return false;
  const p = value as SavedPlan;
  const validNumber = (n: unknown, min: number, max: number) => typeof n === 'number' && n >= min && n <= max;
  const quantity = (n: unknown) => Number.isInteger(n) && validNumber(n, 0, 10000);
  const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  return typeof p.id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(p.id)
    && typeof p.name === 'string' && p.name.length > 0 && p.name.length <= 80
    && typeof p.updatedAt === 'string' && Number.isFinite(Date.parse(p.updatedAt))
    && (p.areaId === null || AREA_STARTS.some((a) => a.id === p.areaId))
    && ['jeans', 'joggers'].includes(p.garmentId) && sizes.includes(p.size)
    && (p.garmentId === 'jeans' ? ['back-pocket', 'front-pocket', 'side-leg', 'front-leg', 'waistband'] :
      ['pocket-cascade', 'side-leg', 'front-leg']).includes(p.zoneId)
    && ['grid', 'hex', 'diagonal', 'scatter'].includes(p.pattern) && ['dense', 'standard', 'airy'].includes(p.density)
    && ['SS6', 'SS8', 'SS10', 'SS12', 'SS16'].includes(p.stoneSize)
    && typeof p.ownW === 'string' && typeof p.ownH === 'string'
    && measurement(p.ownW, 1) !== null && measurement(p.ownH, 1) !== null
    && validNumber(p.sheetW, 30, 620) && validNumber(p.sheetH, 30, 620)
    && validNumber(p.offsetX, 0, p.sheetW) && validNumber(p.offsetY, 0, p.sheetH)
    && Number.isInteger(p.seed) && validNumber(p.seed, 1, 9999)
    && typeof p.mirrored === 'boolean' && typeof p.turned === 'boolean'
    && quantity(p.copies) && p.copies > 0
    && !!p.quantities && typeof p.quantities === 'object' && !Array.isArray(p.quantities)
    && Object.entries(p.quantities).every(([size, n]) => sizes.includes(size) && quantity(n));
}

/** Project a plan onto the measurement schema. Never forward attached files or approvals. */
export function portablePlan(value: unknown): SavedPlan | null {
  if (!isPlan(value)) return null;
  const { id, name, updatedAt, areaId, garmentId, size, zoneId, ownW, ownH, pattern, density, stoneSize,
    sheetW, sheetH, offsetX, offsetY, seed, mirrored, turned, quantities, copies } = value;
  return { id, name, updatedAt, areaId, garmentId, size, zoneId, ownW, ownH, pattern, density, stoneSize,
    sheetW, sheetH, offsetX, offsetY, seed, mirrored, turned, quantities: { ...quantities }, copies };
}

export function loadPlansStrict() {
  const raw: unknown = JSON.parse(localStorage.getItem(PLAN_STORAGE_KEY) ?? '[]');
  if (!Array.isArray(raw) || !raw.every(isPlan)) throw new Error('Invalid local plan data');
  return raw as SavedPlan[];
}

export function readPlans(): SavedPlan[] {
  try {
    return loadPlansStrict();
  } catch {
    return [];
  }
}

/** Save a new plan or remove one explicitly chosen by ID. Leave malformed or newer data alone. */
export function updatePlans(change: SavedPlan | string): SavedPlan[] | null {
  try {
    const current = loadPlansStrict();
    if (typeof change !== 'string' && (!isPlan(change) || current.some((plan) => plan.id === change.id))) return null;
    const updated = typeof change === 'string' ? current.filter((plan) => plan.id !== change) : [change, ...current];
    return writeStorageItem(localStorage, PLAN_STORAGE_KEY, JSON.stringify(updated)) === 'ok' ? updated : null;
  } catch {
    return null;
  }
}
