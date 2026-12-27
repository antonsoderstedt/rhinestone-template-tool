import { describe, expect, it } from 'vitest';
import { contourClearance } from '../src/lib/rhinestone-engine/allOver/silhouetteFill';
import { solveBudget5, type BudgetOptions } from '../src/lib/rhinestone-engine/allOver/stoneBudget';
import { createStudioPlanner } from '../studio2/planner';
import * as wardrobe from '../studio2/wardrobe';

const planner = createStudioPlanner();
const standard: BudgetOptions = {
  w: 100,
  h: 140,
  d: planner.preset.SS6.holeDiameterMm,
  gap: 1.1,
  minimumGap: planner.gap,
  seed: 1827,
  cap: 900,
  top: 95,
  bottom: 12,
  obstacles: [],
  rings: null,
  margin: 0,
};
const solve = (opts: BudgetOptions) => solveBudget5(opts, contourClearance);

describe('Studio stone budget', () => {
  it('protects seams, cutouts and calibrated obstacles before ranking candidates', () => {
    const opts: BudgetOptions = {
      ...standard,
      margin: 5,
      d: 3.61,
      cap: 55,
      rings: [
        [
          [-50, -70],
          [50, -70],
          [50, 70],
          [-50, 70],
        ],
        [
          [-5, -30],
          [5, -30],
          [5, 30],
          [-5, 30],
        ],
      ],
      obstacles: [[21, -17, 6.34]],
    };
    const lists = solve(opts);
    expect(solve(opts)).toEqual(lists);
    expect(lists.map((list) => list.length)).toEqual([36, 45, 55]);
    for (const [x, y] of lists.flat()) {
      const inset = opts.margin + opts.d / 2;
      expect(Math.max(Math.abs(x) - 50, Math.abs(y) - 70)).toBeLessThanOrEqual(-inset);
      expect(Math.hypot(Math.max(0, Math.abs(x) - 5), Math.max(0, Math.abs(y) - 30))).toBeGreaterThanOrEqual(
        inset
      );
      expect(Math.hypot(x - 21, y + 17)).toBeGreaterThanOrEqual((opts.d + 6.34) / 2 + opts.gap);
    }
    expect(solve({ ...opts, rings: [] })).toEqual([[], [], []]);
    expect(solve({ ...opts, gap: 0.49 })).toEqual([]);
    expect(solve({ ...standard, cap: 55 }).flat().length).toBeGreaterThan(100);
  });

  it('reads back every circle on both sides of every wardrobe model in all three tones', () => {
    let count = 0,
      sheets = 0;
    for (const id of Object.keys(wardrobe.models))
      for (const side of ['front', 'back']) {
        const face = wardrobe.silhouette(id, undefined, side)!;
        const opts: BudgetOptions = {
          ...standard,
          w: face.w,
          h: face.h,
          margin: id === 'tee' ? 10 : 6,
          cap: id === 'tee' ? 900 : 80,
          rings: face.rings.map((ring) => ring.map(([u, v]) => [u - face.x, v - face.y])),
        };
        const tones = solve(opts);
        expect(tones).toHaveLength(3);
        if (id === 'tee') expect(tones[1]).toHaveLength(747);
        for (const tone of tones) {
          const stones = tone.map(([x, y]) => ({ x, y, d: opts.d, ss: 'SS6', color: '#ef1234', id: 'budget' }));
          expect(stones.length, id + ' ' + side).toBeGreaterThan(0);
          const plan = planner.prepare([{ id: 'budget' }], stones, planner.defaults({}), false, {});
          expect(plan.errors, id + ' ' + side).toEqual([]);
          const seen: { x: number; y: number; d: number }[] = [];
          plan.pages.forEach((page: unknown, i: number) => {
            planner.checkPage(plan, planner.createPage(plan, page, i), i, seen);
            sheets++;
          });
          planner.checkAll(plan, seen);
          expect(seen).toHaveLength(stones.length);
          expect(
            seen.every((p) => wardrobe.contains(face, p.x + face.x, p.y + face.y, opts.margin + p.d / 2)),
            id + side
          ).toBe(true);
          count += seen.length;
        }
      }
    expect(count).toBeGreaterThan(10000);
    expect(sheets).toBeGreaterThan(200);
  }, 30000);
});
