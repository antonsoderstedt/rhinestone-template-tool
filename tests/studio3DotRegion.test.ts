import { expect, it } from 'vitest';
import { scanRegion, type DotScan } from '../app/studio3/ideas/pictures';
import { analyzeDotPattern } from '../src/lib/rhinestone-engine/studio3/dotPattern';

const widthPx = 180,
  heightPx = 180;
const rgba = new Uint8ClampedArray(widthPx * heightPx * 4).fill(255);
for (let i = 0; i < 100; i++) {
  const x = 10 + 17 * (i % 10),
    y = 10 + 17 * Math.floor(i / 10);
  for (let j = -2; j <= 2; j++)
    for (let k = -2; k <= 2; k++)
      if (j * j + k * k <= 4) rgba.set([180, 0, 20, 255], 4 * ((y + j) * widthPx + x + k));
}
const image = { widthPx, heightPx, rgba };
const scan: DotScan = { ...analyzeDotPattern(image), widthPx, heightPx };
it.each([26, 27, 28, 29])('does not split a dot on a crop boundary %i', (left) => {
  const original = structuredClone(scan);
  const result = scanRegion(image, 50, scan, { left, top: 0, right: 180, bottom: 180 });
  expect(result.candidates).toHaveLength(100);
  const sorted = (s: DotScan) => [...s.candidates].sort((p, q) => p.x - q.x || p.y - q.y);
  expect(sorted(result)).toEqual(sorted(scan));
  expect(scan).toEqual(original);
});
it('recovers omissions in the box and keeps manual edits elsewhere', () => {
  const data = { ...scan, candidates: scan.candidates.slice(2) };
  const result = scanRegion(image, 50, data, { left: 0, top: 0, right: 20, bottom: 20 });
  expect(result.candidates).toHaveLength(99);
  expect(result.candidates).toContainEqual({ ...scan.candidates[0], uncertain: true });
  expect(result.candidates).not.toContainEqual(scan.candidates[1]);
  expect(() => scanRegion(image, 50, data, { left: 1, top: 1, right: 4, bottom: 4 })).toThrow();
});

it.each([true, false])(
  'keeps the previous edit when a threshold moves a centre across the crop (left %s)',
  (left) => {
    const rgba = new Uint8ClampedArray(80 * 80 * 4);
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
    for (let i = 0; i < 16; i++) {
      const x = 10 + 17 * (i % 4),
        y = 10 + 17 * Math.floor(i / 4);
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) rgba[4 * ((y + j) * 80 + x + k)] = k === -1 ? 130 : 200;
    }
    const source = { widthPx: 80, heightPx: 80, rgba };
    const before = { ...analyzeDotPattern(source, 50), widthPx: 80, heightPx: 80 };
    expect(before.candidates).toHaveLength(16);
    expect(() =>
      scanRegion(source, 0, before, { left: left ? 28 : 0, right: left ? 80 : 28, top: 0, bottom: 80 })
    ).toThrow(/flytta.*kanten/i);
  }
);

it.each([
  [14, 5, 8, 94],
  [19, -10, 4, 86],
])(
  'also protects larger centres of radius %i near crop boundaries as sensitivity changes',
  (radius, offset, core, edge) => {
    const rgba = new Uint8ClampedArray(240 * 240 * 4);
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
    for (let i = 0; i < 16; i++) {
      const x = 30 + 60 * (i % 4),
        y = 30 + 60 * Math.floor(i / 4);
      for (let j = -radius; j <= radius; j++)
        for (let k = -radius; k <= radius; k++)
          if (j * j + k * k <= radius ** 2)
            rgba[4 * ((y + j) * 240 + x + k)] = (k - offset) ** 2 + j * j <= core ** 2 ? 200 : 130;
    }
    const source = { widthPx: 240, heightPx: 240, rgba };
    const before = { ...analyzeDotPattern(source), widthPx: 240, heightPx: 240 };
    for (const [left, right] of [
      [edge, 240],
      [0, edge],
    ])
      expect(() => scanRegion(source, 0, before, { left, right, top: 0, bottom: 240 })).toThrow(
        /flytta.*kanten/i
      );
  }
);

it('F13 retains manual additions and exclusions after regional and complete rescans and reports both types of difference', async () => {
  const { correctDot, scanDifference } = await import('../app/studio3/ideas/pictures');
  const removed = correctDot(scan, scan.candidates[0], true);
  const point = { ...scan.candidates[0], x: 5.5, y: 5.5, uncertain: true };
  const edited = correctDot(removed, point, false);
  const first = scanRegion(image, 50, edited, undefined, 'local');
  const second = scanRegion(image, 65, first, { left: 0, top: 0, right: 140, bottom: 140 }, 'inside');
  expect(second.candidates).toHaveLength(100);
  expect(second.candidates).toContainEqual(point);
  const changes = scanDifference(scan.candidates, second.candidates);
  expect(changes.gained).toEqual([point]);
  expect(changes.lost).toEqual([scan.candidates[0]]);
  expect(scanDifference([point], [point, point]).gained).toHaveLength(1);
});
