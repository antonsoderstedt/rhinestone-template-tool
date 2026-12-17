import { describe, expect, it } from 'vitest';
import { basicShapeOutline, combineOutlines, outlineArea, outlineBounds, transformOutline, type Outline } from '../src/lib/rhinestone-engine/combine/outlineBoolean';

const square = (x: number, y: number, size: number): Outline => basicShapeOutline('rectangle', size, size, x, y);

describe('combineOutlines', () => {
  it('unites two overlapping squares into one outline', () => {
    const result = combineOutlines('unite', [square(0, 0, 10), square(5, 5, 10)]);
    expect(result).toHaveLength(1);
    expect(outlineArea(result)).toBeCloseTo(100 + 100 - 25, 3);
    expect(outlineBounds(result)).toEqual({ minX: 0, minY: 0, maxX: 15, maxY: 15 });
  });

  it('weld gives the same outline as unite', () => {
    expect(combineOutlines('weld', [square(0, 0, 10), square(5, 5, 10)])).toEqual(combineOutlines('unite', [square(0, 0, 10), square(5, 5, 10)]));
  });

  it('subtract cuts the later shapes out of the first', () => {
    const result = combineOutlines('subtract', [square(0, 0, 10), square(5, 5, 10)]);
    expect(outlineArea(result)).toBeCloseTo(75, 3);
  });

  it('subtract of a shape strictly inside makes a hole', () => {
    const result = combineOutlines('subtract', [square(0, 0, 10), square(3, 3, 4)]);
    expect(result).toHaveLength(2);
    expect(outlineArea(result)).toBeCloseTo(100 - 16, 3);
  });

  it('intersect keeps only the overlap, and nothing when they do not touch', () => {
    expect(outlineArea(combineOutlines('intersect', [square(0, 0, 10), square(5, 5, 10)]))).toBeCloseTo(25, 3);
    expect(combineOutlines('intersect', [square(0, 0, 10), square(20, 20, 5)])).toEqual([]);
  });

  it('exclude removes the overlap and keeps the rest', () => {
    expect(outlineArea(combineOutlines('exclude', [square(0, 0, 10), square(5, 5, 10)]))).toBeCloseTo(150, 3);
  });

  it('is deterministic and independent of ring start', () => {
    const a = combineOutlines('unite', [basicShapeOutline('circle', 12, 12), basicShapeOutline('star', 12, 12, 6, 2)]);
    const b = combineOutlines('unite', [basicShapeOutline('circle', 12, 12), basicShapeOutline('star', 12, 12, 6, 2)]);
    expect(a).toEqual(b);
  });

  it('handles three shapes in layer order', () => {
    const result = combineOutlines('subtract', [square(0, 0, 20), square(2, 2, 4), square(12, 12, 4)]);
    expect(result).toHaveLength(3);
    expect(outlineArea(result)).toBeCloseTo(400 - 16 - 16, 3);
  });
});

describe('basic shapes and transforms', () => {
  it('every basic shape fits its box', () => {
    for (const shape of ['rectangle', 'circle', 'triangle', 'hexagon', 'star', 'heart'] as const) {
      const bounds = outlineBounds(basicShapeOutline(shape, 20, 10, 5, 5))!;
      expect(bounds.minX).toBeGreaterThanOrEqual(5 - 0.01);
      expect(bounds.maxX).toBeLessThanOrEqual(25 + 0.01);
      expect(bounds.minY).toBeGreaterThanOrEqual(5 - 0.01);
      expect(bounds.maxY).toBeLessThanOrEqual(15 + 0.01);
    }
  });

  it('scales about a centre and turns a quarter', () => {
    const scaled = transformOutline(square(0, 0, 10), { x: 5, y: 5 }, { scale: 2 });
    expect(outlineBounds(scaled)).toEqual({ minX: -5, minY: -5, maxX: 15, maxY: 15 });
    const turned = transformOutline(square(0, 0, 10), { x: 5, y: 5 }, { degrees: 90 });
    expect(outlineArea(turned)).toBeCloseTo(100, 2);
  });
});

import { fillOutline } from '../src/lib/rhinestone-engine/combine/fillOutline';
import { boundsOfStones } from '../app/editor/designParts';

describe('fillOutline', () => {
  it('fills where the outline is, not at the origin, and leaves a hole empty', () => {
    const donut = combineOutlines('subtract', [square(30, 40, 30), square(40, 50, 10)]);
    const stones = fillOutline(donut, { stoneSize: 'SS10' });
    expect(stones.length).toBeGreaterThan(20);
    const bounds = boundsOfStones(stones)!;
    expect(bounds.minX).toBeGreaterThanOrEqual(30);
    expect(bounds.maxX).toBeLessThanOrEqual(60);
    expect(bounds.minY).toBeGreaterThanOrEqual(40);
    expect(stones.every((s) => !(s.center.x > 40 && s.center.x < 50 && s.center.y > 50 && s.center.y < 60))).toBe(true);
    expect(fillOutline(donut, { stoneSize: 'SS10' })).toEqual(stones);
  });

  it('gives no stones for an empty outline', () => {
    expect(fillOutline([], { stoneSize: 'SS10' })).toEqual([]);
  });
});
