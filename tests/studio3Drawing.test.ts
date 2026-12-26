import { describe, expect, it } from 'vitest';
import { collisions, type Point } from '../src/lib/rhinestone-engine/studio3';
import { geometry, holdShape, snapTrace } from '../src/lib/rhinestone-engine/studio3/drawing';
import { gap, holes } from '../app/studio3/project';

const conf = { d: holes.SS6, ss: 'SS6', gap, style: 'raw', maxCount: 5000, seed: 7 };
const start = { x: 10, y: 10 };
const end = { x: 110, y: 10 };
const trace = [start, { x: 60, y: 10 }, end];
const oval = [start, { x: 80, y: 45 }];

describe('Rita geometry in mm', () => {
  it('keeps snapped straight lines, arcs and circles recognisable', () => {
    const line = snapTrace('line', oval, true);
    const { x, y } = line.at(-1)!;
    expect((Math.atan2(y - start.y, x - start.x) * 180) / Math.PI).toBeCloseTo(30);
    const circle = snapTrace('oval', oval, true);
    expect(circle.at(-1)).toEqual({ x: 80, y: 80 });
    const arc = geometry('arc', trace, { ...conf, bend: 25 });
    expect(arc.path[Math.floor(arc.path.length / 2)]).toEqual({ x: 60, y: -15 });
    expect(holdShape(arc.path, 3)).toMatchObject({ tool: 'arc', bend: 25 });
    expect(holdShape(geometry('oval', circle, conf).path, 3)?.tool).toBe('oval');
    expect(holdShape([...trace.slice(0, 1), { x: 20, y: 10 }, ...trace.slice(1)], 3)?.tool).toBe('line');
    expect(holdShape([start, { x: 60, y: -120 }, { x: 30, y: 40 }, end], 3)).toBeUndefined();
  });
  it('smooths without losing endpoints', () => {
    const path = [start, { x: 50, y: 14 }, end];
    const raw = geometry('free', path, { ...conf, smoothing: 0 });
    const soft = geometry('free', path, { ...conf, smoothing: 95 });
    expect(raw.path).toEqual(path);
    expect(soft.path[0]).toEqual(start);
    expect(soft.path.at(-1)).toEqual(end);
    expect(Math.max(...soft.path.map((q) => q.y))).toBeLessThan(14);
  });
  it('tracks one, two or three rows on either side independent of drawing direction', () => {
    const seam = (points: Point[], side: 1 | -1) =>
      geometry('seam', points, { ...conf, rows: 3, edge: 6, flank: side, bend: 0 });
    for (const points of [trace, [...trace].reverse()]) {
      const { dots } = seam(points, 1);
      const ys = [...new Set(dots.map((d) => +d.y.toFixed(4)))];
      expect(ys).toHaveLength(3);
      expect(ys[0]).toBeCloseTo(16);
      expect(seam(points, -1).dots[0].y).toBeCloseTo(4);
      expect(collisions(dots, gap)).toEqual([]);
    }
  });
  it('supports painted rivet guards, corners and heart accents', () => {
    const knee = [start, { x: 60, y: 50 }, end];
    const guard = { x: 60, y: 60, r: 9 };
    const options = { ...conf, bend: -10, rows: 2, heart: true };
    const all = geometry('seam', knee, options).dots;
    const protectedDots = geometry('seam', knee, { ...options, guards: [guard] }).dots;
    expect(protectedDots.length).toBeGreaterThan(30);
    expect(protectedDots.length).toBeLessThan(all.length);
    expect(protectedDots.every((d) => Math.hypot(d.x - guard.x, d.y - guard.y) >= guard.r + d.d / 2)).toBe(
      true
    );
    expect(collisions(protectedDots, gap)).toEqual([]);
  });
  it('scatters reproducibly across a radius with safe holes', () => {
    const dots = geometry('scatter', trace, { ...conf, radius: 11 }).dots;
    expect(dots).toEqual(geometry('scatter', trace, { ...conf, radius: 11 }).dots);
    expect(dots.length).toBeGreaterThan(35);
    expect(Math.max(...dots.map((d) => Math.abs(d.y - 10)))).toBeLessThanOrEqual(11);
    expect(collisions(dots, gap)).toEqual([]);
  });
  it('rejects unbounded or invalid input', () => {
    expect(() => geometry('arc', [start, { x: NaN, y: 10 }], conf)).toThrow();
    expect(() => geometry('seam', trace, { ...conf, rows: Infinity })).toThrow();
    expect(() => geometry('free', Array(13000).fill(start), conf)).toThrow();
  });
});
