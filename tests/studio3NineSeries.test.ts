import { describe, expect, it } from 'vitest';
import {
  originalKit,
  originalGlyphs,
  originalSizes,
  standardFrames,
  daggSeries,
} from '../src/lib/rhinestone-engine/studio3/originals';
import { cardSvg } from '../src/lib/rhinestone-engine/studio3/alphabet';

const dagg = 'original:line';
const samples = [
  { series: 'greek', count: 69, sample: 'Σοφία Έλλη Μαΐου Οδυσσέας Ω' },
  { series: 'cyrillic', count: 74, sample: 'Марія Київ Ґанок Ёж Надежда' },
] as const;

describe.each(samples)('Dagg $series', ({ series, count, sample }) => {
  it.each(originalSizes)('aligns independent %s packs with replacement Swedish cards', (ss) => {
    const letters = daggSeries.find((s) => s.id === series)!.groups.join('');
    expect(letters).toHaveLength(count);
    expect(new Set(letters).size).toBe(count);
    for (const factor of [1, 1.25]) {
      const standard = originalKit(dagg, ss, standardFrames, factor).flatMap((s) => s.cards);
      const sheets = originalKit(dagg, ss, standardFrames, factor, series);
      const cards = sheets.flatMap((s) => s.cards);
      expect(cards.map((c) => c.character).join('')).toBe(letters);
      expect(new Set([...cards, ...standard].map((c) => c.height)).size).toBe(1);
      expect(new Set([...cards, ...standard].map((c) => c.baseline)).size).toBe(1);
      const artwork = originalGlyphs(dagg, ss, letters, factor);
      for (const [index, c] of cards.entries()) expect(c.points.length).toBe(artwork[index].points.length);
      const svg = sheets.map(cardSvg).join('');
      expect(svg.match(/<rect /g)).toHaveLength(count);
      expect(svg.match(/<circle /g)).toHaveLength(artwork.reduce((n, g) => n + g.points.length, 0));
      expect(svg).not.toMatch(/<(?:path|image|use|text)\b/);
    }
    expect(originalGlyphs(dagg, ss, sample.normalize('NFD'))).toEqual(originalGlyphs(dagg, ss, sample));
    expect(() => originalKit('original:sport', ss, standardFrames, 1, series)).toThrow();
    expect(() => originalGlyphs('original:bubble', ss, sample)).toThrow();
  });
});
