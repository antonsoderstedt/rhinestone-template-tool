import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as opentype from 'opentype.js';
import { describe, it, expect } from 'vitest';
import { arabicLayout, arabicRun, normalizeArabic } from '../app/studio3/arabic';
import { normalizeClosedPolylines } from '../src/lib/rhinestone-engine/fill/compositeShape';

const file = readFileSync('public/studio3-fonts/Tajawal-Bold.ttf');
const font = opentype.parse(Uint8Array.from(file).buffer);
describe('offline Arabic glyph shaping for Studio 3', () => {
  it('uses the original licensed Tajawal Bold font', () => {
    expect(createHash('sha256').update(file).digest('hex')).toBe(
      '0342ab6b74b6bd1b4b5bf7beda45a9734a2b3147a31e8a3a45b6a3417a52d9d7',
    );
    expect(readFileSync('public/studio3-fonts/OFL.txt', 'utf8')).toContain('SIL Open Font License, Version 1.1');
  });
  it('matches HarfBuzz reference glyphs and offsets from left to right, in the font’s original units', () => {
    const run = (text: string) => arabicRun(font, text).map(({ glyph, x }) => [glyph.index, x]);
    expect(run('حبيبي')).toEqual([
      [463, 0],
      [395, 675],
      [465, 1061],
      [395, 1447],
      [407, 1833],
    ]);
    expect(run('مريم')).toEqual([
      [452, 0],
      [464, 673],
      [414, 1084],
      [453, 1485],
    ]);
    expect(run('بب')).toEqual([
      [393, 0],
      [394, 918],
    ]);
    expect(run('لا')).toEqual([[472, 0]]);
    expect(run('لأ')).toEqual([[468, 0]]);
    expect(run('بء')).toEqual([
      [261, 0],
      [268, 542],
    ]);
    expect(run('ةب')).toEqual([
      [268, 0],
      [269, 898],
    ]);
    expect(run('فاطمة الزهراء')).toEqual([
      [261, 0],
      [267, 542],
      [414, 913],
      [459, 1314],
      [415, 1961],
      [450, 2362],
      [267, 2695],
      [3, 3001],
      [396, 3241],
      [454, 3784],
      [429, 4449],
      [392, 5284],
      [441, 5630],
    ]);
  });
  it('welds neighbouring joins while preserving detached points and counters', () => {
    const word = arabicLayout(font, 'حبيبي', 0);
    const pieces = normalizeClosedPolylines(word);
    expect(pieces.filter((p) => !p.isHole)).toHaveLength(7);
    const joined = normalizeClosedPolylines(arabicLayout(font, 'بب', 0));
    expect(joined.filter((p) => !p.isHole)).toHaveLength(3);
    const m = normalizeClosedPolylines(arabicLayout(font, 'محمد', 0));
    expect(m.some((p) => p.isHole)).toBe(true);
    for (const v of [-35, 35]) {
      const arc = arabicLayout(font, 'حبيبي', v);
      expect(arc).not.toEqual(word);
      expect(arc.every((r) => r.closed && r.points.every((p) => Number.isFinite(p.x + p.y)))).toBe(true);
      expect(normalizeClosedPolylines(arc).filter((p) => !p.isHole)).toHaveLength(7);
    }
  });
  it('refuses mixed direction, vowel marks, controls and missing letters without silently rewriting names', () => {
    expect(normalizeArabic('أحمد')).toBe('أحمد');
    for (const text of ['حبيبي A', 'ليلى 24', 'سَلام', 'ع\u200dلي', 'علي!', 'گ', '۱۲', '١٢', ' ', 'ع\nلي']) {
      expect(() => normalizeArabic(text)).toThrow(/arabisk/i);
    }
    expect(() => arabicLayout(font, 'ا', 60)).toThrow(/båge/i);
  });
});
