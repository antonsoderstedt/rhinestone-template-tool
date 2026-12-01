/** The owner's quote inputs (copies, flock price, time, wage, margin), remembered in this browser. Nothing here knows a price: the owner types it. */

import { DEFAULT_JOB_QUOTE_SETTINGS, type JobQuoteSettings } from '@/src/lib/rhinestone-engine/index';

export const JOB_QUOTE_STORAGE_KEY = 'rhinestone-job-quote';

const number = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const price = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10_000_000 ? value : null);

export function sanitizeJobQuoteSettings(value: unknown): JobQuoteSettings {
  const d = DEFAULT_JOB_QUOTE_SETTINGS;
  if (typeof value !== 'object' || value === null) return { ...d };
  const r = value as Record<string, unknown>;
  return {
    copies: Math.floor(number(r.copies, 1, 100_000, d.copies)),
    flockPricePerM2: price(r.flockPricePerM2),
    flockMarginMm: number(r.flockMarginMm, 0, 200, d.flockMarginMm),
    setupMinutes: number(r.setupMinutes, 0, 10_000, d.setupMinutes),
    minutesPer100Stones: number(r.minutesPer100Stones, 0, 10_000, d.minutesPer100Stones),
    hourlyRate: price(r.hourlyRate),
    marginPercent: number(r.marginPercent, 0, 1000, d.marginPercent),
  };
}

export function readJobQuoteSettings(storage: Pick<Storage, 'getItem'> | null = typeof window === 'undefined' ? null : window.localStorage): JobQuoteSettings {
  try {
    const raw = storage?.getItem(JOB_QUOTE_STORAGE_KEY);
    return sanitizeJobQuoteSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return sanitizeJobQuoteSettings(null);
  }
}

export function writeJobQuoteSettings(settings: JobQuoteSettings, storage: Pick<Storage, 'setItem'> | null = typeof window === 'undefined' ? null : window.localStorage): void {
  try {
    storage?.setItem(JOB_QUOTE_STORAGE_KEY, JSON.stringify(sanitizeJobQuoteSettings(settings)));
  } catch {
    // storage full or blocked: the quote still works for this visit
  }
}
