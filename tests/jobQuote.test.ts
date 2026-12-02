import { describe, expect, it } from 'vitest';
import { DEFAULT_JOB_QUOTE_SETTINGS, createJobQuote, estimateStoneUsage, type JobQuoteSettings, type StoneSizeId } from '../src/lib/rhinestone-engine/index';

const stones = (counts: Partial<Record<StoneSizeId, number>>) => Object.entries(counts).flatMap(([size, n]) => Array.from({ length: n! }, () => ({ stoneSize: size as StoneSizeId })));
const settings = (over: Partial<JobQuoteSettings> = {}): JobQuoteSettings => ({ ...DEFAULT_JOB_QUOTE_SETTINGS, ...over });
const size = { widthMm: 100, heightMm: 50 };

describe('what a job costs and takes (plan 2.3)', () => {
  it('has no money in it until the owner has typed a price, and says the quote is incomplete', () => {
    const q = createJobQuote(stones({ SS10: 300 }), size, settings());
    expect(q).toMatchObject({ stoneCost: null, flockCost: null, labourCost: null, subtotal: null, total: null, perPiece: null, complete: false });
    expect(q.stonesPerPiece).toBe(300);
    // the work is still counted: 15 min set-up and 8 min for every hundred stones
    expect(q.minutesInJob).toBe(15 + 3 * 8);
  });

  it('adds up stones, flock and work, and a margin on top', () => {
    const q = createJobQuote(stones({ SS10: 288 }), size, settings({ flockPricePerM2: 200, hourlyRate: 300, marginPercent: 10 }), { wastePercent: 0, pricePerPackBySize: { SS10: 50 } });
    expect(q.usage.totalPacks).toBe(2);
    expect(q.stoneCost).toBe(100); // 2 packs of 144 at 50
    // flock: (100 + 2*5) x (50 + 2*5) mm = 110 x 60 = 66 cm2, at 200 a m2
    expect(q.flockAreaCm2).toBe(66);
    expect(q.flockCost).toBe(1.32);
    // work: 15 + 288/100*8 = 38.04 minutes at 300 an hour
    expect(q.minutesInJob).toBe(38.04);
    expect(q.labourCost).toBe(190.2);
    expect(q.subtotal).toBe(291.52);
    expect(q.total).toBe(320.67);
    expect(q.perPiece).toBe(320.67);
    expect(q.complete).toBe(true);
  });

  it('buys the stones for the whole job, not for each piece: ten pieces of 100 stones are 1,000 stones', () => {
    const one = createJobQuote(stones({ SS10: 100 }), size, settings({ copies: 1 }), { wastePercent: 0, pricePerPackBySize: { SS10: 10 } });
    const ten = createJobQuote(stones({ SS10: 100 }), size, settings({ copies: 10 }), { wastePercent: 0, pricePerPackBySize: { SS10: 10 } });
    expect(one.usage.totalPacks).toBe(1);
    expect(ten.stonesInJob).toBe(1000);
    expect(ten.usage.totalPacks).toBe(7); // 1,000 / 144 rounded up, not ten packs
    expect(ten.stoneCost).toBe(70);
    // set-up once, work for every piece
    expect(ten.minutesInJob).toBe(15 + 10 * 8);
    expect(estimateStoneUsage(stones({ SS10: 1000 }), { wastePercent: 0 }).totalPacks).toBe(7);
  });

  it('counts each stone size on its own, and the flock for every piece', () => {
    const q = createJobQuote(stones({ SS6: 200, SS10: 100 }), size, settings({ copies: 3, flockPricePerM2: 100 }), { wastePercent: 0, pricePerPackBySize: { SS6: 5, SS10: 8 } });
    expect(q.usage.lines.map((l) => [l.stoneSize, l.stoneCount, l.packs])).toEqual([['SS6', 600, 5], ['SS10', 300, 3]]);
    expect(q.stoneCost).toBe(3 * 8 + 5 * 5);
    expect(q.flockCost).toBe(1.98); // 66 cm2 x 3 pieces at 100 a m2
  });

  it('a size without a price makes the stone cost, and so the quote, incomplete', () => {
    const q = createJobQuote(stones({ SS6: 100, SS10: 100 }), size, settings({ flockPricePerM2: 100, hourlyRate: 100 }), { pricePerPackBySize: { SS6: 5 } });
    expect(q.stoneCost).toBeNull();
    expect(q.flockCost).not.toBeNull();
    expect(q.subtotal).not.toBeNull();
    expect(q.complete).toBe(false);
  });

  it('is nothing for an empty design, and refuses nonsense instead of passing it on', () => {
    const empty = createJobQuote([], size, settings({ hourlyRate: 100 }));
    expect(empty).toMatchObject({ stonesInJob: 0, minutesInJob: 0, complete: false });
    const odd = createJobQuote(stones({ SS10: 10 }), { widthMm: Number.NaN, heightMm: -5 }, settings({ copies: Number.NaN, flockMarginMm: -3, hourlyRate: -10, marginPercent: Number.POSITIVE_INFINITY }));
    expect(odd.copies).toBe(1);
    expect(odd.labourCost).toBeNull();
    expect(Number.isFinite(odd.flockAreaCm2)).toBe(true);
    expect(createJobQuote(stones({ SS10: 10 }), size, settings({ copies: 2.9 })).copies).toBe(2);
  });

  it('is deterministic', () => {
    const a = createJobQuote(stones({ SS10: 123 }), size, settings({ flockPricePerM2: 90, hourlyRate: 250, marginPercent: 25 }), { pricePerPackBySize: { SS10: 40 } });
    const b = createJobQuote(stones({ SS10: 123 }), size, settings({ flockPricePerM2: 90, hourlyRate: 250, marginPercent: 25 }), { pricePerPackBySize: { SS10: 40 } });
    expect(a).toEqual(b);
  });
});

describe('stones per colour in the quote', () => {
  const stones = [
    { stoneSize: 'SS10' as const, colour: '#ffffff' },
    { stoneSize: 'SS10' as const, colour: '#FFFFFF' },
    { stoneSize: 'SS10' as const, colour: '#111111' },
    { stoneSize: 'SS10' as const },
  ];
  it('counts the stones of the whole job per colour, most first, colours case-insensitive', () => {
    const quote = createJobQuote(stones, { widthMm: 50, heightMm: 20 }, { ...DEFAULT_JOB_QUOTE_SETTINGS, copies: 5 });
    expect(quote.colours).toEqual([{ colour: '#ffffff', stonesInJob: 10 }, { colour: '#111111', stonesInJob: 5 }]);
  });
  it('has no colour lines when no stone has a colour', () => {
    expect(createJobQuote([{ stoneSize: 'SS10' as const }], { widthMm: 10, heightMm: 10 }, DEFAULT_JOB_QUOTE_SETTINGS).colours).toEqual([]);
  });
});
