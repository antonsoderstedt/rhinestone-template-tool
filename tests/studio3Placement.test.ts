import { describe, expect, it } from 'vitest';
import { collisions, fill, placementStats, vinylEnvelope, type Dot } from '../src/lib/rhinestone-engine/studio3';
import { contourClearance } from '../src/lib/rhinestone-engine/allOver/silhouetteFill';
import { getDefaultMaterialProfile } from '../src/lib/rhinestone-engine/profiles/materialProfiles';

const styles = ['rings', 'spiral', 'infill', 'fadeRadial'];
const square = (r: number, x = 0, y = 0) => [
  { x: x - r, y: y - r },
  { x: x + r, y: y - r },
  { x: x + r, y: y + r },
  { x: x - r, y: y + r },
];
const holes = [square(80, 10, 20), square(14, 10, 20)];
const opts = { d: 4.39, ss: 'SS16', gap: 0.77, seed: 23, margin: 3, maxCount: 95 };
const obstacle = { x: 24, y: 55, ss: 'SS20', d: 5.28 };
const gap = getDefaultMaterialProfile().minimumEdgeSpacingMm;

describe('Studio 3 circular and mixed placements', () => {
  it.each(styles)(
    '%s is repeatable, uses all quarters of the panel, respects cut-outs, budgets and locked work',
    (style) => {
      const settings = { ...opts, style, obstacles: [obstacle] };
      const dots = fill(holes, settings);
      expect(fill(holes, settings)).toEqual(dots);
      expect(dots.length).toBeGreaterThan(25);
      expect(dots.length).toBeLessThanOrEqual(settings.maxCount);
      expect(new Set(dots.map((p) => String(p.x > 10) + String(p.y > 20))).size).toBe(4);
      expect(collisions([...dots, obstacle], opts.gap)).toEqual([]);
      const shape = holes.map((r) => r.map((p) => [p.x, p.y] as const));
      for (const d of new Set(dots.map((p) => p.d))) {
        const inside = contourClearance(shape, d / 2 + opts.margin);
        expect(dots.filter((p) => p.d === d).every((p) => inside(p.x, p.y))).toBe(true);
      }
      expect(fill(holes, { ...settings, maxCount: 3 }).length).toBeLessThanOrEqual(3);
      expect(fill([square(0.1)], settings)).toEqual([]);
      expect(() => fill([square(1000)], settings)).toThrow();
    },
  );
  it('keeps ring radii discrete while a single spiral grows continuously from the centre', () => {
    const coords = (style: string) =>
      fill([square(45)], { ...opts, style, maxCount: 1000 }).map((p) => Math.hypot(p.x, p.y));
    const radii = coords('rings'),
      spiral = coords('spiral');
    expect(new Set(radii.map((r) => r.toFixed(4))).size).toBeLessThan(15);
    expect(spiral.length).toBeGreaterThan(50);
    expect(spiral.every((r, i) => !i || r > spiral[i - 1])).toBe(true);
    expect(radii[0]).toBe(0);
    expect(spiral[0]).toBe(0);
  });
  it('reduces areal density from the centre out, with reproducible variation', () => {
    const a = { ...opts, style: 'fadeRadial', maxCount: 40000 };
    const dots = fill([square(130)], a);
    const inner = dots.filter((p) => Math.hypot(p.x, p.y) < 55).length;
    const outer = dots.filter((p) => Math.hypot(p.x, p.y) >= 105).length;
    expect(inner).toBeGreaterThan(outer);
    expect(fill([square(130)], { ...a, seed: 132 })).not.toEqual(dots);
  });
  it('fills actual interstices with smaller approved stock, even with SS6 selected', () => {
    for (const [ss, d] of [
      ['SS6', 2.54],
      ['SS10', 3.43],
      ['SS16', 4.39],
    ] as const) {
      const settings = { ...opts, ss, d, style: 'infill', margin: 0, gap: 0, maxCount: 40000 };
      const dots = fill([square(42)], settings);
      expect(new Set(dots.map((p) => p.ss))).toEqual(new Set(['SS6', ss === 'SS6' ? 'SS10' : ss]));
      expect(collisions(dots, gap)).toEqual([]);
      const small = dots.find((p) => p.ss === 'SS6' && Math.abs(p.x) < 10 && Math.abs(p.y) < 10)!;
      const touching = dots.filter(
        (p) => p.ss !== 'SS6' && Math.hypot(p.x - small.x, p.y - small.y) < (p.d + small.d) / 2 + gap + 0.01,
      );
      expect(touching).toHaveLength(4);
    }
  });
  it('uses the smaller size where the primary cannot fit next to a reserved position', () => {
    const blocked = { x: 3.45, y: 0, ss: 'SS6', d: 2.54 };
    const dots = fill([square(10)], { ...opts, style: 'infill', gap: 0, margin: 0, obstacles: [blocked] });
    expect(dots).toContainEqual({ x: 0, y: 0, ss: 'SS6', d: 2.54 });
    expect(collisions([...dots, blocked], gap)).toEqual([]);
  });
  it.each(styles)('caps %s on a large panel without truncating the bottom', (style) => {
    const dots = fill([square(480)], { ...opts, style, maxCount: 1600 });
    expect(dots.some((p) => p.y > 250)).toBe(true);
    expect(dots.some((p) => p.y < -250)).toBe(true);
    expect(dots.length).toBeLessThanOrEqual(1600);
    expect(collisions(dots, opts.gap)).toEqual([]);
  });
});

describe('Studio 3 layer measurements', () => {
  it('finds the least edge spacing among unequal holes including coincidences', () => {
    const dots: Dot[] = Array.from({ length: 650 }, (_, i) => ({
      ss: 'SS6',
      d: 2.54 + (i % 3),
      x: ((i * 431) % 607) - 340,
      y: ((i * 29) % 113) - 40,
    }));
    const min = dots.reduce(
      (best, p, i) =>
        dots.slice(i + 1).reduce((n, q) => Math.min(n, Math.hypot(p.x - q.x, p.y - q.y) - (p.d + q.d) / 2), best),
      Infinity,
    );
    expect(placementStats(dots).minimumGap).toBeCloseTo(min, 8);
    expect(placementStats([obstacle]).minimumGap).toBeNull();
    expect(placementStats([obstacle, obstacle]).minimumGap).toBeCloseTo(-5.28);
    expect(placementStats([])).toEqual({ minimumGap: null, cutLength: 0 });
    expect(placementStats(dots).cutLength).toBeCloseTo(dots.reduce((s, p) => s + Math.PI * p.d, 0));
  });
  it('measures a long vertical line and a full 40k lattice without relying on x sorting', () => {
    const line = Array.from({ length: 40000 }, (_, i) => ({ ...obstacle, x: 0, y: i * 6 }));
    expect(placementStats(line).minimumGap).toBeCloseTo(0.72);
    expect(
      placementStats(line.map((p, i) => ({ ...p, x: 6 * (i % 200), y: 6 * Math.floor(i / 200) }))).minimumGap,
    ).toBeCloseTo(0.72);
    expect(
      placementStats([...Array<Dot>(40000).fill(obstacle), { ...obstacle, x: 500, d: 8 }]).minimumGap,
    ).toBeCloseTo(-5.28);
  });
  it('offsets vinyl with an open counter and enough space for the entire hole', () => {
    const rings = [square(45), square(16)];
    const expanded = vinylEnvelope(rings, 2.54, 1.2);
    expect(expanded).toHaveLength(2);
    const stones = fill(expanded, { ...opts, style: 'contour', ss: 'SS6', d: 2.54, margin: 0, maxCount: 1200 });
    const edgeDistance = ({ x, y }: Dot) => Math.max(Math.abs(x), Math.abs(y));
    expect(stones.some((p) => edgeDistance(p) < 16)).toBe(true);
    expect(stones.some((p) => edgeDistance(p) > 45)).toBe(true);
    for (const p of stones) {
      const nearestOutside = Math.hypot(Math.max(0, Math.abs(p.x) - 45), Math.max(0, Math.abs(p.y) - 45));
      expect(Math.max(nearestOutside, 16 - edgeDistance(p)) - p.d / 2).toBeGreaterThanOrEqual(1.2);
    }
    expect(() => vinylEnvelope(rings, 2.54, 0)).toThrow();
  });
});
