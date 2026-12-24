import { describe, expect, it } from 'vitest';
import { brush, collisions, fill, type Dot } from '../src/lib/rhinestone-engine/studio3';
import { contourClearance } from '../src/lib/rhinestone-engine/allOver/silhouetteFill';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../src/lib/rhinestone-engine/profiles/materialProfiles';

const ss = 'SS10';
const d = getRecommendedHoleDiameter(ss);
const settings = { ss, d, gap: 0.8, seed: 27, margin: 1, maxCount: 110 };
const square = (a: number, b: number) => [
  { x: a, y: a },
  { x: b, y: a },
  { x: b, y: b },
  { x: a, y: b },
];
const rings = [square(-45, 45), square(-9, 9)];
const obstacle = { ss: 'SS20', d: 5.28, x: 21, y: 0 };
const stroke = [
  { x: -35, y: 0 },
  { x: -13, y: 20 },
  { x: 0, y: 0 },
  { x: 42, y: 0 },
];

describe('Studio 3 mm geometry', () => {
  it('marks both sides of every mixed-diameter conflict, including repeated points', () => {
    const small = { x: -2, y: 0, d: 2, ss: 'SS6' };
    const points = [small, { ...small, x: 2.5, d: 6 }, { ...small, x: 7.3 }, { ...small, x: 30 }, small];
    expect(collisions(points, 0.8)).toEqual([0, 1, 4]);
    expect(collisions(points, 0.81)).toEqual([0, 1, 2, 4]);
    expect(collisions([small, small], 0.8)).toEqual([0, 1]);
  });
  it('matches independent pair checks over negative, mixed-size and repeated cells', () => {
    const dots = Array.from({ length: 140 }, (_, i) => ({
      ss,
      x: ((i * 67) % 83) - 50,
      y: ((i * 39) % 65) - 30,
      d: 2 + (i % 5),
    }));
    const expected = dots.flatMap((a, i) =>
      dots.some((b, j) => i !== j && Math.hypot(a.x - b.x, a.y - b.y) < (a.d + b.d) / 2 + settings.gap - 1e-9)
        ? [i]
        : [],
    );
    expect(collisions(dots, settings.gap)).toEqual(expected);
  });
  function safe(dots: Dot[]) {
    expect(dots.length).toBeGreaterThan(5);
    expect(dots.length).toBeLessThanOrEqual(settings.maxCount);
    expect(collisions([...dots, obstacle], settings.gap)).toEqual([]);
    for (const a of dots) {
      for (const b of [obstacle, ...dots]) {
        if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) + 1e-8 < (a.d + b.d) / 2 + settings.gap)
          throw Error('Insufficient edge gap');
      }
    }
  }
  it.each(['line', 'raw', 'smooth', 'double', 'scatter', 'fade', 'mixed'])(
    '%s follows the stroke predictably',
    (style) => {
      const opts = { ...settings, style, obstacles: [obstacle] };
      const dots = brush(stroke, opts);
      expect(brush(stroke, opts)).toEqual(dots);
      safe(dots);
      if (style === 'mixed') expect(new Set(dots.map((p) => p.ss)).size).toEqual(2);
      if (style === 'line') expect(dots.every((p) => p.y === 0)).toBe(true);
    },
  );
  it('uses the entire path under a budget, handles a single tap and respects the material minimum', () => {
    const opts = { ...settings, style: 'smooth', gap: 0, maxCount: 6 };
    const p = brush(stroke, opts);
    expect(p).toHaveLength(6);
    expect(p[0]).toMatchObject(stroke[0]);
    expect(p.at(-1)).toMatchObject(stroke.at(-1)!);
    expect(brush([stroke[0], stroke[0]], opts)).toHaveLength(1);
    expect(
      collisions(brush(stroke, { ...opts, maxCount: 110 }), getDefaultMaterialProfile().minimumEdgeSpacingMm),
    ).toEqual([]);
  });
  it.each(['contour', 'double', 'flow', 'grid', 'hex', 'diagonal', 'pave', 'scatter', 'fadeDown', 'fadeUp'])(
    '%s respects holes, margins, other stones and budget',
    (style) => {
      const opts = { ...settings, style, obstacles: [obstacle] };
      const dots = fill(rings, opts);
      expect(fill(rings, opts)).toEqual(dots);
      safe(dots);
      const shape = rings.map((r) => r.map((p) => [p.x, p.y] as const));
      expect(dots.every((p) => contourClearance(shape, p.d / 2 + settings.margin)(p.x, p.y))).toBe(true);
      if (style === 'pave') expect(new Set(dots.map((p) => p.ss)).size).toEqual(2);
      if (style === 'scatter') expect(fill(rings, { ...opts, seed: 51 })).not.toEqual(dots);
    },
  );
  it('distinguishes inner offsets from outlines, rejects malformed values and empty shapes safely', () => {
    const opts = { ...settings, style: 'contour', maxCount: 4000 };
    const single = fill(rings, opts).length;
    const double = fill(rings, { ...opts, style: 'double' }).length;
    expect(single).toBeGreaterThan(50);
    expect(double).toBeGreaterThan(single);
    expect(fill(rings, { ...opts, style: 'flow' }).length).toBeGreaterThan(double);
    expect(fill([], opts)).toEqual([]);
    expect(fill([square(0, 1)], opts)).toEqual([]);
    expect(brush([], opts)).toEqual([]);
    expect(() => brush(stroke, { ...opts, d: NaN })).toThrow();
    expect(() => fill(rings, { ...opts, maxCount: Infinity })).toThrow();
  });
});

it('keeps a continuous ring when an exact arc pitch would shorten its chords', () => {
  const pitch = d + settings.gap + 0.002;
  const radius = (20 * pitch) / (2 * Math.PI) + 0.001;
  const loop = Array.from({ length: 256 }, (_, i) => ({
    x: radius * Math.cos((i * Math.PI) / 128),
    y: radius * Math.sin((i * Math.PI) / 128),
  }));
  const dots = brush(loop, { ...settings, style: 'raw', closed: true });
  expect(dots).toHaveLength(19);
  expect(collisions(dots, settings.gap)).toEqual([]);
});

it('balances the inner and outer tracks of a double brush around a bend', () => {
  const loop = Array.from({ length: 65 }, (_, i) => ({
    x: 25 * Math.cos((i * Math.PI) / 64),
    y: 25 * Math.sin((i * Math.PI) / 64),
  }));
  const dots = brush(loop, { ...settings, style: 'double' });
  const inner = dots.filter((p) => Math.hypot(p.x, p.y) < 25);
  expect(inner.length).toBeGreaterThanOrEqual(16);
  expect(dots.length - inner.length).toBeGreaterThanOrEqual(19);
  expect(collisions(dots, settings.gap)).toEqual([]);
});
