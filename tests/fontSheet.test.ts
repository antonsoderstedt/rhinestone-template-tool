import { expect, it } from 'vitest';
import { sheetRows, rowCuts } from '../src/lib/rhinestone-engine/studio3/fontSheet';

const dots = [5, 8, 11, 20, 23, 26].map((y, i) => ({ x: 3 + i, y }));
it('keeps each original centre exactly once, even with descenders', () => {
  const cuts = rowCuts(dots, 32, 2);
  expect(cuts).toEqual([0, 15.5, 32]);
  const rows = sheetRows('Åg\niy', dots, cuts, 2);
  expect(rows.map(r => r.keys)).toEqual(['Åg', 'iy']);
  expect(rows.flatMap(r => r.points)).toEqual(dots);
  expect(rows[1].points[0] === dots[3]).toEqual(true);
});
it('keeps a separate mark and accepts normalized characters', () => {
  const rows = sheetRows('A\u0308\ng', dots, [0, 14, 32], 2);
  expect(rows[0].keys).toEqual('Ä');
  expect(rows[0].points.length).toEqual(3);
});
it('rejects duplicate, blank and oversized rows, cut holes and missing dots', () => {
  for (const keys of ['Å\nA\u030A', 'A\n', 'A A\nB', 'a'.repeat(65)]) {
    expect(() => sheetRows(keys, dots, [0, 15, 32], 2)).toThrow();
  }
  for (const cut of [1, 11.5, NaN, 35]) {
    expect(() => sheetRows('A\nB', dots, [0, cut, 32], 2)).toThrow();
  }
});
it('uses all points without assuming detector order', () => {
  const input = [...dots].reverse();
  expect(rowCuts(input, 32, 2)).toEqual([0, 15.5, 32]);
  expect(sheetRows('Q', input, [0, 32], 2)[0].points).toEqual(input);
});
