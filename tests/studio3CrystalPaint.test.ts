import { describe, expect, it } from 'vitest';
import { getDefaultMaterialProfile } from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import {
  marks,
  type Mark,
  type Paint,
  type Part,
  type XY,
} from '../src/lib/rhinestone-engine/studio3/composition';
import { paint } from '../src/lib/rhinestone-engine/studio3/paint';
import { segmentDistance } from '../src/lib/rhinestone-engine/studio3/quality';
import { collisions, reserve } from '../src/lib/rhinestone-engine/studio3/spacing';

const sizes = [
  { ss: 'SS6', d: 2.54 },
  { ss: 'SS10', d: 3.43 },
  { ss: 'SS16', d: 4.39 },
];
const base: Paint = {
  frame: { x: -55, y: 283, w: 160, h: 140 },
  part: { kind: 'circle', x: 50, y: 50, w: 100, h: 100, tilt: 0, count: 1, turns: 6, ink: 0, fill: 'outline' },
  seed: 172,
  color: '#ffb35c',
  fade: 'none',
  gap: 0.8,
  limit: 1200,
  sizes,
};
function draw(kind: Mark, part: Partial<Part> = {}, input: Partial<Paint> = {}) {
  return paint({ ...base, ...input, part: { ...base.part, kind, ...part } });
}
const xs = (points: XY[]) => points.map((p) => p.x);
const ys = (points: XY[]) => points.map((p) => p.y);

describe('Crystal · procedural garment drawing', () => {
  it.each(marks.filter((kind) => kind !== 'void'))(
    '%s is deterministic, bounded and safe across all repeats and sizes',
    (kind) => {
      const options = { count: 2, tilt: -9, fill: 'double' as const };
      const original = JSON.stringify(base);
      const result = draw(kind, options, { limit: 127 });
      expect(draw(kind, options, { limit: 127 })).toEqual(result);
      expect(JSON.stringify(base)).toBe(original);
      expect(result.dots.length).toBeGreaterThan(7);
      expect(result.dots.length).toBeLessThanOrEqual(127);
      expect(
        result.dots.every((p) => p.color === base.color && sizes.some((s) => s.ss === p.ss && s.d === p.d))
      ).toBe(true);
      expect(collisions(result.dots, base.gap + reserve)).toEqual([]);
      expect(result.rings.every((r) => r.length >= 3 && r.every((p) => Number.isFinite(p.x + p.y)))).toBe(true);
    }
  );

  it('uses world millimetres for a rotated loop and a stone-free mask', () => {
    const opts = { x: 25, y: 75, w: 60, h: 20, tilt: 90 };
    for (const kind of ['loop', 'void'] as const) {
      const { rings, dots } = draw(kind, {
        ...opts,
        points: [
          [0, 0],
          [100, 0],
          [100, 100],
          [0, 100],
        ],
      });
      expect(rings).toHaveLength(1);
      expect(Math.min(...xs(rings[0]))).toBeCloseTo(-109);
      expect(Math.max(...xs(rings[0]))).toBeCloseTo(-81);
      expect(Math.min(...ys(rings[0]))).toBeCloseTo(270);
      expect(Math.max(...ys(rings[0]))).toBeCloseTo(366);
      if (kind === 'void') expect(dots).toEqual([]);
      else expect(dots.length).toBeGreaterThan(15);
    }
  });

  it('preserves the ends and a bend of a small user-defined path under a tight budget', () => {
    const { dots } = draw(
      'path',
      {
        w: 50,
        h: 50,
        points: [
          [0, 0],
          [80, 15],
          [100, 100],
        ],
      },
      { limit: 11 }
    );
    expect(dots).toHaveLength(11);
    expect(dots[0]).toMatchObject({ x: -95, y: 248 });
    expect(dots.at(-1)).toMatchObject({ x: -15, y: 318 });
    expect(dots.some((p) => p.x > -38 && p.y < 266)).toBe(true);
  });

  it.each(['path', 'flow'] as const)(
    '%s stays on the measured guide, including irregularly sampled corners',
    (kind) => {
      const guide = [
        { x: 34, y: 10 },
        { x: 34, y: 11 },
        { x: 34, y: 11 },
        { x: 60, y: 139 },
        { x: 80, y: 310 },
      ];
      const { dots } = draw(kind, {}, { frame: { ...base.frame, guide } });
      expect(dots[0]).toMatchObject(guide[0]);
      expect(dots.at(-1)).toMatchObject(guide.at(-1)!);
      expect(dots.every((d) => guide.slice(1).some((p, i) => segmentDistance(d, guide[i], p) < 1e-7))).toBe(
        true
      );
    }
  );

  it('offsets a shorter stroke parallel to a guide and follows the arc-length centre of a long sleeve', () => {
    const guide = [
      { x: -80, y: 20 },
      { x: -80, y: 31 },
      { x: -80, y: 420 },
    ];
    const frame = { x: -80, y: 220, w: 80, h: 400, guide };
    const path = draw('path', { x: 60, h: 50 }, { frame });
    expect(path.dots.every((p) => Math.abs(p.x + 72) < 1e-8)).toBe(true);
    expect(path.dots[0].y).toBeCloseTo(120);
    expect(path.dots.at(-1)!.y).toBeCloseTo(320);
    const { rings } = draw('diamond', { count: 5, w: 40, h: 9 }, { frame });
    expect(rings).toHaveLength(5);
    expect(Math.min(...ys(rings.flat()))).toBeLessThan(50);
    expect(Math.max(...ys(rings.flat()))).toBeGreaterThan(390);
    expect(xs(rings.flat()).every((x) => Math.abs(x + 80) <= 16.00001)).toBe(true);
  });

  it('distributes a small budget across the entire field, uses only the supplied sizes and honours the material minimum', () => {
    const { dots } = draw('field', { fill: 'solid' }, { limit: 61, gap: 0 });
    expect(Math.max(...ys(dots)) - Math.min(...ys(dots))).toBeGreaterThan(100);
    expect(new Set(dots.map((p) => p.ss))).toEqual(new Set(sizes.map((s) => s.ss)));
    const { dots: dense } = draw('field', { fill: 'solid' }, { sizes: [sizes[0]], gap: 0, limit: 40000 });
    expect(collisions(dense, getDefaultMaterialProfile().minimumEdgeSpacingMm + reserve)).toEqual([]);
    expect(dense.length).toBeGreaterThan(1700);
  });

  it('keeps sparse seeded scatter at garment scale and fades towards the named edge or away from centre', () => {
    const frame = { x: 0, y: 0, w: 450, h: 700 };
    const input = { frame, limit: 40000 };
    const { dots } = draw('scatter', {}, input);
    expect(dots.length).toBeGreaterThan(300);
    expect(dots.length).toBeLessThan(3000);
    expect(draw('scatter', {}, { ...input, seed: 991 }).dots).not.toEqual(dots);
    for (const fade of ['up', 'down', 'radial'] as const) {
      const faded = draw('scatter', {}, { ...input, fade }).dots;
      const count = (test: (p: XY) => boolean) => faded.filter(test).length;
      if (fade === 'radial') {
        expect(count((p) => Math.abs(p.y) < 175 && Math.abs(p.x) < 112.5)).toBeGreaterThan(
          count((p) => Math.abs(p.y) > 262.5)
        );
      } else {
        const sign = fade === 'up' ? 1 : -1;
        expect(count((p) => p.y * sign > 0)).toBeGreaterThan(2 * count((p) => p.y * sign < 0));
      }
    }
  });

  it.each(['flower', 'butterfly'] as const)(
    'draws %s with independently closed contours and seeded details',
    (kind) => {
      const { rings, dots } = draw(kind);
      expect(rings.length).toBeGreaterThanOrEqual(5);
      expect(draw(kind, {}, { seed: 991 }).rings).not.toEqual(rings);
      expect(draw(kind, { fill: 'solid' }).dots.length).toBeGreaterThan(dots.length);
    }
  );

  it('keeps concentric rows at the requested radii and retains their outer diameter in mm', () => {
    const frame = { x: -43.8, y: 311, w: 104, h: 104 };
    const { dots, rings } = draw('radial', { turns: 4 }, { frame, sizes: [sizes[0]] });
    expect(rings).toHaveLength(4);
    expect(Math.max(...xs(rings[0])) - Math.min(...xs(rings[0]))).toBeCloseTo(104, 7);
    const step = (104 - sizes[0].d) / 8;
    const radii = dots.map((p) => Math.hypot(p.x - frame.x, p.y - frame.y));
    expect(radii.every((r) => Math.abs(r - Math.round(r / step) * step) < 0.01)).toBe(true);
    expect(new Set(radii.map((r) => Math.round(r / step)))).toEqual(new Set([1, 2, 3, 4]));
  });

  it('keeps the requested sizes and spacing on a curved stripe', () => {
    const guide = [
      { x: 0, y: 0 },
      { x: 0, y: 125 },
      { x: 160, y: 160 },
      { x: 160, y: 280 },
    ];
    const frame = { x: 80, y: 140, w: 36, h: 405, guide };
    const { dots } = draw('field', { fill: 'solid' }, { frame });
    expect(dots.length).toBeGreaterThan(300);
    expect(dots.every((p) => guide.slice(1).some((q, i) => segmentDistance(p, guide[i], q) < 18))).toBe(true);
    expect(collisions(dots, base.gap + reserve)).toEqual([]);
    expect(new Set(dots.map((p) => p.ss))).toEqual(new Set(sizes.map((s) => s.ss)));
  });

  it('uses each requested size even in a three-hole path', () => {
    const { dots } = draw(
      'path',
      {
        points: [
          [50, 0],
          [50, 100],
        ],
      },
      { limit: 3 }
    );
    expect(new Set(dots.map((p) => p.ss))).toEqual(new Set(sizes.map((p) => p.ss)));
  });

  it('carries a field over several bends when the stroke exceeds a single field in length', () => {
    const guide = [
      { x: -130, y: 20 },
      { x: -130, y: 960 },
      { x: 120, y: 960 },
      { x: 120, y: 20 },
    ];
    const frame = { x: -5, y: 490, w: 46, h: 2130, guide };
    const { dots } = draw('field', {}, { frame, limit: 600 });
    expect(dots.length).toBeLessThanOrEqual(600);
    expect(dots.filter((p) => p.y < 150 && p.x < 0).length).toBeGreaterThan(10);
    expect(dots.filter((p) => p.y < 150 && p.x > 0).length).toBeGreaterThan(10);
    expect(collisions(dots, base.gap + reserve)).toEqual([]);
  });

  it('allows vinyl-only and negative-space runs while limiting work even for a long gesture', () => {
    const cut = draw('flower', { turns: 8 }, { limit: 0 });
    expect(cut.dots).toEqual([]);
    expect(cut.rings).toHaveLength(9);
    expect(draw('void', { count: 3 }).rings).toHaveLength(3);
    const guide = Array.from({ length: 4096 }, (_, i) => ({ x: Math.sin(i * 0.01) * 50, y: i * 0.25 }));
    const { dots } = draw('path', {}, { frame: { ...base.frame, guide }, limit: 17 });
    expect(dots).toHaveLength(17);
    expect(dots.at(-1)).toMatchObject(guide.at(-1)!);
    expect(() => draw('path', {}, { frame: { ...base.frame, guide: [...guide, guide[0]] } })).toThrow();
  });

  it('rejects invalid dimensions, controls, physical sizes, counts and work limits', () => {
    expect(() => draw('loop', { w: NaN })).toThrow();
    expect(() =>
      draw('path', {
        points: [
          [0, 0],
          [200, 10],
        ],
      })
    ).toThrow();
    expect(() => draw('path', {}, { sizes: [] })).toThrow();
    expect(() => draw('circle', { count: 1000 })).toThrow();
    expect(() => draw('field', {}, { limit: 40001 })).toThrow();
  });
});
