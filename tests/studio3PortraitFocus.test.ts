import { expect, it } from 'vitest';
import { portrait, inFocus } from '../src/lib/rhinestone-engine/studio3/portrait';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';

const config = { width: 140, ss: 'SS6', d: 2.54, gap: 0.508, threshold: 150, invert: false };
const focus = [{ x: 0.25, y: 0.5, rx: 0.16, ry: 0.19 }];
const both = { widthPx: 280, heightPx: 120, rgba: new Uint8ClampedArray(280 * 120 * 4) };
for (let y = 0; y < 120; y++)
  for (let x = 0; x < 280; x++) {
    const v = Math.abs((x % 140) - 70) < 38 && Math.abs(y - 60) <= 1 ? 169 : 194;
    both.rgba.set([v, v, v, 255], (x + y * 280) * 4);
  }
it('resolves a pale detail only in selected areas and still verifies the real gap', () => {
  expect(portrait(both, config)).toHaveLength(0);
  const points = portrait(both, { ...config, focus });
  expect(points.length).toBeGreaterThan(6);
  expect(points.every((p) => inFocus(focus, p.x / 140, p.y / 60))).toBe(true);
  expect(collisions(points, config.gap)).toHaveLength(0);
  expect(portrait(both, { ...config, focus })).toEqual(points);
});
it('checks the selection before geometry work', () => {
  for (const bad of [
    { ...focus[0], rx: 0 },
    { ...focus[0], x: Infinity },
    { ...focus[0], y: 1.5 },
  ]) {
    expect(() => portrait(both, { ...config, focus: [bad] })).toThrow();
  }
  expect(() => portrait(both, { ...config, focus: Array(40).fill(focus[0]) })).toThrow();
});
it('leaves uniform and transparent pixels alone even in an enlarged focus', () => {
  for (const color of [255, 0]) {
    const image = { ...both, rgba: new Uint8ClampedArray(both.rgba.length).fill(color) };
    expect(portrait(image, { ...config, focus })).toHaveLength(0);
  }
});
