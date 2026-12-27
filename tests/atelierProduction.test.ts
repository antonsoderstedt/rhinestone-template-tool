import { describe, expect, it } from 'vitest';
import { buildMotif } from '../studio2/atelierBuilder';
import { cleanRecipe, hues, kinds, sizes } from '../studio2/atelierRecipes';
import { createStudioPlanner } from '../studio2/planner';

describe('Atelier designs in the production planner', () => {
  const planner = createStudioPlanner();
  for (const kind of Object.keys(kinds))
    for (const ss of Object.keys(sizes)) {
      it('round-trips the ' + kind + ' design as ' + ss + ' trial circles in millimetres', () => {
        const recipe = cleanRecipe({ kind, ss, pair: kind === 'pocket', width: 144, budget: 295, seed: 33 });
        const d = planner.preset[ss].holeDiameterMm;
        const { stones, width, height } = buildMotif(recipe, d, planner.gap);
        const points = stones.map(({ x, y, accent }) => ({
          id: 'motif',
          x: x - width / 2,
          y: y - height / 2,
          ss,
          d,
          color: hues[accent ? recipe.hue : 'silver'][1],
        }));
        const plan = planner.prepare([{ id: 'motif', zone: 'work' }], points, planner.defaults({}), false, {});
        expect(points.length).toBeGreaterThan(0);
        expect(points.length).toBeLessThanOrEqual(recipe.budget);
        expect(plan.errors).toEqual([]);
        expect(plan.pages).toHaveLength(1);
        expect(plan.approved).toBe(false);
        const svg = planner.createPage(plan, plan.pages[0], 0);
        expect(svg).toContain('uncalibrated-override');
        expect(svg.match(/<circle\b/g)).toHaveLength(points.length);
        expect(svg).not.toMatch(/<(path|image|rect|use)\b/);
        const seen: unknown[] = [];
        planner.checkPage(plan, svg, 0, seen);
        planner.checkAll(plan, seen);
        expect(seen).toHaveLength(points.length);
      });
    }
});
