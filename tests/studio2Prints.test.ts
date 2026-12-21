import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { GARMENT_PRINTS, garmentPrint, printDefaults } from '../src/lib/rhinestone-engine/allOver/garmentPrints';
import { createStudioPlanner } from '../studio2/planner';
import { cutClearance4 } from '../studio2/check';
import * as cutEngine4 from '../studio2/cutEngine';
import type { StoneSizeId } from '../src/lib/rhinestone-engine/types';

type Motif = { id: string; w: number; h: number; ss: StoneSizeId; pitch: number };
type Dot = { x: number; y: number; d: number; ss: string };
const browser = { lib: {} as Record<string, Motif>, sizes: {} as Record<string, number> };
const code = ['canvasGeometry', 'art'].map((name) => readFileSync('studio2/' + name + '.js', 'utf8')).join('\n;\n');
const runtime = () =>
  runInNewContext(code + '\n;({geometry, points, canvasGeometry20})', {
    ...browser,
    cutEngine4,
    cutClearance4,
    stoneColor: () => '#fedcba',
    doc: {},
  });

beforeAll(async () => {
  vi.stubGlobal('window', browser);
  try {
    await import('../studio2/engine');
  } finally {
    vi.unstubAllGlobals();
  }
});

const object = (m: Motif, ss = m.ss) => ({
  type: 'motif',
  key: m.id,
  id: 'item',
  ss,
  w: m.w,
  h: m.h,
  a: 0,
  x: 0,
  y: 0,
  original: true,
  gap: Math.max(0.51, m.pitch - browser.sizes[ss]),
});

describe('Studio 2 garment repeats', () => {
  it('keeps the original tile, repeat interval and four-way joins for every repeating design', () => {
    const { geometry, points, canvasGeometry20 } = runtime();
    const repeating = GARMENT_PRINTS.filter((d) => d.w);
    expect(repeating.length).toBeGreaterThanOrEqual(40);
    for (const design of repeating) {
      const m = browser.lib[design.id];
      const original = garmentPrint({ ...printDefaults(design, m.ss), seed: 1 });
      const o = object(m);
      const dots = geometry(o);
      const placed = points(o) as Dot[];
      expect([dots.stepX, dots.stepY], design.id).toEqual([original.stepX, original.stepY]);
      expect(placed.length, design.id).toBe(original.stones.length);
      expect(
        placed.every((p, i) => {
          const s = original.stones[i];
          return (
            p.ss === s.stoneSize &&
            p.d === s.holeDiameterMm &&
            Math.abs(p.x + m.w / 2 + 10 - s.center.x) < 1e-6 &&
            Math.abs(p.y + m.h / 2 + 10 - s.center.y) < 1e-6
          );
        }),
        design.id
      ).toBe(true);
      const stepY = dots.stepY || m.h;
      const nine = canvasGeometry20.repeatTile(dots, dots.stepX, stepY) as [number, number, string, string][];
      expect(nine.length, design.id).toBe(9 * dots.length);
      expect(
        nine.every(([x, y, , ss], i) => {
          const k = Math.floor(i / dots.length);
          const p = placed[i % dots.length];
          return (
            (ss || o.ss) === p.ss &&
            Math.abs(x - p.x - ((k % 3) - 1) * original.stepX) < 1e-6 &&
            Math.abs(y - p.y - (Math.floor(k / 3) - 1) * stepY) < 1e-6
          );
        }),
        design.id
      ).toBe(true);
      const sheet = nine.map(([x, y, , size]) => ({ x, y, d: browser.sizes[size || o.ss] }));
      expect(cutClearance4(sheet).conflicts, design.id).toBe(0);
    }
  }, 30000);

  it.each(['SS6', 'SS10', 'SS12', 'SS20'] as const)('preserves both sizes and holes into SVG at %s', (ss) => {
    const { geometry, points } = runtime();
    const planner = createStudioPlanner();
    for (const id of ['accent', 'rain']) {
      const design = GARMENT_PRINTS.find((d) => d.id === id)!;
      const opts = printDefaults(design, ss);
      const o = object({ id, ss, w: opts.widthMm, h: opts.heightMm, pitch: opts.pitch });
      const original = garmentPrint(opts);
      const base = points(o) as Dot[];
      const plan = planner.prepare([o], base, planner.defaults({}), false, {});
      expect(plan.errors).toEqual([]);
      expect(plan.holes).toHaveLength(2);
      const seen: unknown[] = [];
      const files = plan.pages.map((page: unknown, i: number) => {
        const svg = planner.createPage(plan, page, i);
        planner.checkPage(plan, svg, i, seen);
        return svg;
      });
      planner.checkAll(plan, seen);
      for (const size of [ss, opts.accentSize!]) {
        const count = original.stones.filter((p) => p.stoneSize === size).length;
        expect(base.filter((p) => p.ss === size && p.d === browser.sizes[size])).toHaveLength(count);
        expect(files.join('').split('data-stone-size="' + size + '"').length - 1).toBe(count);
      }
      const uniform = points({ ...o, uniform20: true }) as Dot[];
      expect(uniform.every((p) => p.ss === ss)).toBe(true);
      expect(geometry(o).stepX).toBe(original.stepX);
    }
  });

  it('scales the interval with the actual fixed layout and retains it through manual edits', () => {
    const { geometry } = runtime();
    const d = browser.lib.hearts;
    const opts = printDefaults(GARMENT_PRINTS.find((m) => m.id === d.id)!, d.ss);
    const original = garmentPrint(opts);
    const o = { ...object(d), policy: 'fixed', w: d.w * 1.25, h: d.h * 1.3 };
    const [x, y] = geometry(o)[0];
    const dots = geometry({ ...o, stoneEdits20: [{ u: x / o.w, v: y / o.h, color: '#123456' }] });
    expect(dots.stepX).toBeCloseTo(original.stepX * 1.25, 6);
    expect(dots.stepY).toBeCloseTo(original.stepY * 1.3, 6);
  });

  it('uses the generated interval for changed density and an unequal width and height', () => {
    const { geometry } = runtime();
    const d = browser.lib.hearts;
    const design = GARMENT_PRINTS.find((m) => m.id === d.id)!;
    const o = { ...object(d), w: 398, h: 292, gap: 1.98 };
    const original = garmentPrint({
      ...printDefaults(design, d.ss),
      widthMm: o.w,
      heightMm: o.h,
      pitch: browser.sizes[o.ss] + o.gap,
    });
    const dots = geometry(o);
    expect(dots.stepX).toBe(original.stepX);
    expect(dots.stepY).toBe(original.stepY);
    expect(dots.length).toBe(original.stones.length);
  });
});
