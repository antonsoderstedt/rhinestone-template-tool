import { describe, expect, it } from 'vitest';
import { bubble, sport } from '../src/lib/rhinestone-engine/studio3/originals/sport';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';

const caps = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const digits = '0123456789';
const alphabet = caps + caps.toLowerCase() + digits;
const sizes = [
  { ss: 'SS6', d: 2.54, pitch: 3.1 },
  { ss: 'SS8', d: 3, pitch: 3.52 },
  { ss: 'SS10', d: 3.43, pitch: 4 },
  { ss: 'SS12', d: 3.8, pitch: 4.325 },
];

for (const [family, draw] of Object.entries({ Arena: sport, Bubbel: bubble })) {
  describe(family, () => {
    it.each(sizes)('places 62 distinct, repeatable glyphs on a common baseline for $ss', ({ ss, d, pitch }) => {
      const seen = new Set<string>();
      for (const character of alphabet) {
        const points = draw(character, pitch, ss);
        expect(points.length, character).toBeGreaterThan(8);
        expect(draw(character, pitch, ss)).toEqual(points);
        expect(collisions(points.map((p) => ({ ...p, ss, d })), pitch - d), character).toEqual([]);
        const left = Math.min(...points.map((p) => p.x));
        const key = points.map(({ x, y }) => [x - left, y].join(',')).sort().join('|');
        expect(seen.has(key), character).toBe(false);
        seen.add(key);
        const ys = points.map((p) => p.y);
        expect(ys).toContain(0);
        expect(Math.max(...ys) > 0, character).toBe('gjpqy'.includes(character));
        if ((caps + digits).includes(character)) {
          expect(-Math.min(...ys) / pitch).toBeGreaterThanOrEqual(9);
          expect(-Math.min(...ys) / pitch).toBeLessThanOrEqual(14);
        }
      }
    });

    it('gives small and large stones their own details, leaving unsupported symbols to the caller', () => {
      expect(draw('8', 4, 'SS6')).not.toEqual(draw('8', 4, 'SS10'));
      expect(draw('?', 4)).toEqual([]);
    });

    it('keeps the centre of 0 open and both openings in 8 separate', () => {
      for (const { ss, pitch } of sizes) {
        for (const digit of '08') {
          const points = draw(digit, pitch, ss);
          const xs = points.map((p) => p.x);
          const centre = (Math.min(...xs) + Math.max(...xs)) / 2;
          const rows = [...new Set(points.map((p) => p.y))].sort((a, b) => a - b);
          const gaps = rows.map((y) => points.every((p) => p.y !== y || Math.abs(p.x - centre) > pitch));
          const openings = gaps.filter((open, i) => open && !gaps[i - 1]);
          expect(openings, ss + ' ' + digit).toHaveLength(digit === '0' ? 1 : 2);
        }
      }
    });
  });
}

it('keeps Arena jersey numbers tabular and taller than capitals', () => {
  for (const { ss, pitch } of sizes) {
    const cap = Math.min(...sport('H', pitch, ss).map((p) => p.y));
    const widths = new Set<number>();
    for (const number of digits) {
      const points = sport(number, pitch, ss);
      const xs = points.map((p) => p.x);
      widths.add(Math.max(...xs) - Math.min(...xs));
      expect(Math.min(...points.map((p) => p.y))).toBeLessThan(cap);
    }
    expect(widths.size).toBe(1);
  }
});
