import { describe, expect, it } from 'vitest';
import { double, serif } from '../src/lib/rhinestone-engine/studio3/originals/serif';

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const sizes = [
  { ss: 'SS6', pitch: 3.1 },
  { ss: 'SS8', pitch: 3.52 },
  { ss: 'SS10', pitch: 4 },
  { ss: 'SS12', pitch: 4.32 },
];

for (const [family, draw] of [['Silke', serif], ['Eko', double]] as const) {
  describe(family, () => {
    it.each(sizes)('draws 62 distinct, repeatable and separated glyphs for $ss', ({ ss, pitch }) => {
      const seen = new Set<string>();
      const cap = Math.min(...draw('H', pitch, ss).map(p => p.y));
      const body = Math.min(...draw('x', pitch, ss).map(p => p.y));
      expect(body).toBeGreaterThan(cap);
      for (const c of letters) {
        const dots = draw(c, pitch, ss);
        const label = family + ' ' + ss + ' ' + c;
        expect(dots, label).toEqual(draw(c, pitch, ss));
        expect(dots.length, label).toBeGreaterThan(6);
        const left = Math.min(...dots.map(p => p.x));
        const top = Math.min(...dots.map(p => p.y));
        const bottom = Math.max(...dots.map(p => p.y));
        if (/[A-Z0-9]/.test(c)) expect(top, label).toBeCloseTo(cap);
        if (/[acemnorsuvwxz]/.test(c)) expect(top, label).toBeCloseTo(body);
        if (/[gjpqy]/.test(c)) expect(bottom, label).toBeGreaterThan(pitch);
        else if (c !== 'Q') expect(bottom, label).toBeCloseTo(0);
        const shape = dots.map(p => [(p.x - left).toFixed(5), (p.y - top).toFixed(5)].join(',')).sort();
        seen.add(shape.join('|'));
        let closest = Infinity;
        for (const [i, p] of dots.entries()) {
          for (let j = 0; j < i; j++) {
            closest = Math.min(closest, Math.hypot(p.x - dots[j].x, p.y - dots[j].y));
          }
        }
        expect(closest, label).toBeGreaterThanOrEqual(pitch - 1e-9);
      }
      expect(seen.size).toBe(letters.length);
    });

    it('redraws the smaller stones with additional positions and leaves unsupported characters empty', () => {
      expect(draw('H', 3.1, 'SS6').length).toBeGreaterThan(draw('H', 4, 'SS10').length);
      expect(draw('?', 4)).toEqual([]);
      expect(() => draw('H', 0)).toThrow(RangeError);
      expect(() => draw('H', Number.NaN)).toThrow(RangeError);
    });
  });
}

it.each(sizes)('keeps Silke’s serif feet and Eko’s parallel uprights in $ss', ({ ss, pitch }) => {
  const silk = serif('I', pitch, ss);
  const echo = double('I', pitch, ss);
  const foot = silk.filter(p => p.y === 0);
  const stem = silk.filter(p => Math.abs(p.y + 3 * pitch) < 1e-8);
  expect(stem).toHaveLength(2);
  expect(foot.length).toBeGreaterThan(stem.length);
  const pair = echo.filter(p => Math.abs(p.y + 3 * pitch) < 1e-8);
  expect(pair).toHaveLength(2);
  expect(Math.abs(pair[0].x - pair[1].x)).toBeGreaterThan(1.5 * pitch);
});

it.each(sizes)('keeps the open terminals of Eko’s 6 and 9 clear of the bowls in $ss', ({ ss, pitch }) => {
  for (const digit of '69') {
    const dots = double(digit, pitch, ss);
    const cap = -Math.min(...dots.map(p => p.y));
    const right = Math.max(...dots.map(p => p.x));
    const opening = dots.filter(p =>
      digit === '6' ? p.x > right / 2 && -p.y > cap * 0.6 : p.x < right / 2 && -p.y < cap * 0.4,
    );
    expect(opening.length).toBeGreaterThan(1);
    for (const p of opening) expect(digit === '6' ? right - p.x : p.x).toBeGreaterThan(2 * pitch);
  }
});
