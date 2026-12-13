/** The owner's cutter speeds (or a timed "seconds per stone"), remembered in this browser. */

import { DEFAULT_CUT_TIME_SETTINGS, type CutTimeSettings } from '@/src/lib/rhinestone-engine/index';

export const CUT_TIME_STORAGE_KEY = 'rhinestone-cut-time';

const number = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function sanitizeCutTimeSettings(value: unknown): CutTimeSettings {
  const d = DEFAULT_CUT_TIME_SETTINGS;
  if (typeof value !== 'object' || value === null) return { ...d };
  const r = value as Record<string, unknown>;
  const measured = typeof r.measuredSecondsPerStone === 'number' && Number.isFinite(r.measuredSecondsPerStone) && r.measuredSecondsPerStone > 0 ? Math.min(600, r.measuredSecondsPerStone) : null;
  return {
    cutSpeedMmPerS: number(r.cutSpeedMmPerS, 1, 1000, d.cutSpeedMmPerS),
    holeOverheadSec: number(r.holeOverheadSec, 0, 60, d.holeOverheadSec),
    travelSpeedMmPerS: number(r.travelSpeedMmPerS, 1, 5000, d.travelSpeedMmPerS),
    measuredSecondsPerStone: measured,
  };
}

export function readCutTimeSettings(storage: Pick<Storage, 'getItem'> | null = typeof window === 'undefined' ? null : window.localStorage): CutTimeSettings {
  try {
    const raw = storage?.getItem(CUT_TIME_STORAGE_KEY);
    return sanitizeCutTimeSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return sanitizeCutTimeSettings(null);
  }
}

export function writeCutTimeSettings(settings: CutTimeSettings, storage: Pick<Storage, 'setItem'> | null = typeof window === 'undefined' ? null : window.localStorage): void {
  try {
    storage?.setItem(CUT_TIME_STORAGE_KEY, JSON.stringify(sanitizeCutTimeSettings(settings)));
  } catch {
    // storage full or blocked: the estimate still works for this visit
  }
}
