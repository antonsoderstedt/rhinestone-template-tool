import { describe, expect, it } from 'vitest';
import { DEFAULT_JOB_QUOTE_SETTINGS, createJobQuote } from '../src/lib/rhinestone-engine/index';
import { JOB_QUOTE_STORAGE_KEY, readJobQuoteSettings, sanitizeJobQuoteSettings, writeJobQuoteSettings } from '../app/lib/jobQuoteSettings';
import { quoteSummary } from '../app/editor/JobQuoteCard';

describe('the quote inputs the owner types (plan 2.3)', () => {
  it('start from the defaults, with no price in them', () => {
    expect(sanitizeJobQuoteSettings(null)).toEqual(DEFAULT_JOB_QUOTE_SETTINGS);
    expect(DEFAULT_JOB_QUOTE_SETTINGS.flockPricePerM2).toBeNull();
    expect(DEFAULT_JOB_QUOTE_SETTINGS.hourlyRate).toBeNull();
  });

  it('keep what is sane and drop the rest: a negative price is no price, a count is a whole number of at least 1', () => {
    expect(sanitizeJobQuoteSettings({ copies: 3.7, flockPricePerM2: 120, hourlyRate: -5, marginPercent: 25, setupMinutes: 'x', minutesPer100Stones: 6 })).toEqual({
      ...DEFAULT_JOB_QUOTE_SETTINGS, copies: 3, flockPricePerM2: 120, hourlyRate: null, marginPercent: 25, minutesPer100Stones: 6,
    });
    expect(sanitizeJobQuoteSettings({ copies: 0 }).copies).toBe(1);
    expect(sanitizeJobQuoteSettings({ copies: 1e12 }).copies).toBe(100_000);
  });

  it('are kept in the browser, and a broken entry gives the defaults', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    writeJobQuoteSettings({ ...DEFAULT_JOB_QUOTE_SETTINGS, copies: 12, hourlyRate: 250 }, storage);
    expect(readJobQuoteSettings(storage)).toMatchObject({ copies: 12, hourlyRate: 250 });
    store.set(JOB_QUOTE_STORAGE_KEY, 'not json');
    expect(readJobQuoteSettings(storage)).toEqual(DEFAULT_JOB_QUOTE_SETTINGS);
  });

  it('the quote can be copied as text, with a missing price said out loud', () => {
    const stones = Array.from({ length: 150 }, () => ({ stoneSize: 'SS10' as const }));
    const complete = createJobQuote(stones, { widthMm: 100, heightMm: 50 }, { ...DEFAULT_JOB_QUOTE_SETTINGS, copies: 2, flockPricePerM2: 100, hourlyRate: 200 }, { wastePercent: 0, pricePerPackBySize: { SS10: 20 } });
    const text = quoteSummary(complete, 'Hej');
    expect(text).toContain('2 × 150 stones = 300 stones');
    expect(text).toContain('SS10: 3 packs');
    expect(text).toMatch(/Total: [\d.]+ \([\d.]+ a piece\)$/);
    const none = quoteSummary(createJobQuote(stones, { widthMm: 100, heightMm: 50 }, DEFAULT_JOB_QUOTE_SETTINGS), 'Hej');
    expect(none).toContain('Total: (no prices typed yet)');
  });
});
