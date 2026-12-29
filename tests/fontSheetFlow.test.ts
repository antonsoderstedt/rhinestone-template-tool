import { expect, it } from 'vitest';
import { analyzeDotPattern } from '../src/lib/rhinestone-engine/studio3/dotPattern';
import { rowCuts, sheetRows } from '../src/lib/rhinestone-engine/studio3/fontSheet';
import type { LetterGlyph } from '../src/lib/rhinestone-engine/studio3/alphabet';
import { makeGlyphs, partitions, pictureDots } from '../app/studio3/alphabets/source';
import { holes } from '../app/studio3/project';

it('imports all 20 detected centres with the active SS6 profile and checks collisions', () => {
  const widthPx = 400, heightPx = 320;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4).fill(255);
  for (const ox of [50, 250]) for (const oy of [35, 195]) {
    for (const [dx, dy] of [[0, 0], [0, 38], [0, 76], [38, 76], [76, 76]]) {
      for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
        const k = 4 * ((oy + dy + j) * widthPx + ox + dx + i);
        if (i * i + j * j <= 100) rgba.fill(0, k, k + 3);
      }
    }
  }
  const image = { widthPx, heightPx, rgba };
  const scan = { ...analyzeDotPattern(image), widthPx, heightPx };
  const points = pictureDots({ name: 'test', image, preview: '', reference: '', scan }, 40, 'SS6', true, 0, false);
  expect(points).toHaveLength(20);
  const rows = sheetRows('AB\nfg', points, rowCuts(points, 32, 2), holes.SS6);
  let result: LetterGlyph[] = [];
  for (const row of rows) {
    result = makeGlyphs(row.keys, row.points, partitions(row.keys, 40, row.points, 'SS6'), row.top + 12, 'SS6', result);
  }
  expect(result.map(g => [g.character, g.points.length])).toEqual([['A', 5], ['B', 5], ['f', 5], ['g', 5]]);
  expect(() => makeGlyphs('A', [{ x: 5, y: 5 }, { x: 6, y: 5 }], [0, 40], 10, 'SS6', [])).toThrow(/tätt/);
});
