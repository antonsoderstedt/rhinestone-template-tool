import { it, expect } from 'vitest';
import { applyIdeas } from '../app/studio3/apply';
import { productionPlan } from '../app/studio3/export';
import { reviewPlans } from '../app/studio3/ideas/patterns';
import { createProject, parseProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { analyzeDotPattern } from '../src/lib/rhinestone-engine/studio3/dotPattern';
import { groupDots } from '../src/lib/rhinestone-engine/studio3/dotGroups';

it('retains 378 centres, colour assignments and sizes through reopening and production', async () => {
  const widthPx = 401,
    heightPx = 321;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  const centres = Array.from({ length: 378 }, (_, i) => {
    const x = 100 + (i % 18) * 12,
      y = 40 + Math.floor(i / 18) * 12,
      r = i % 2 ? 3 : 2;
    for (let j = -r; j <= r; j++)
      for (let k = -r; k <= r; k++)
        if (j * j + k * k <= r * r)
          rgba.set(i % 2 ? [255, 0, 0, 255] : [255, 255, 255, 255], 4 * ((y + j) * widthPx + x + k));
    return { x: x + 0.5, y: y + 0.5 };
  });
  const { candidates, pattern } = analyzeDotPattern({ widthPx, heightPx, rgba });
  expect(pattern?.points).toHaveLength(378);
  expect(candidates.map(({ x, y }) => ({ x, y }))).toEqual(centres);
  const { groups, indices } = groupDots(candidates);
  expect(groups.map((g) => g.count)).toEqual([189, 189]);
  expect(groups.map((g) => g.color)).toEqual(['#ffffff', '#ff0000']);
  groups[1].ss = 'SS10';
  expect(() =>
    reviewPlans(candidates, indices, groups, { widthPx, heightPx: 20, name: 'Höjd' }, 200.5),
  ).toThrow(/höjd/);
  const [{ item }] = reviewPlans(
    candidates,
    indices,
    groups,
    { widthPx, heightPx, name: 'Två färger' },
    200.5,
  );
  const placed = await applyIdeas({ ...createProject(), layers: [] }, [item]);
  const reopened = parseProject(JSON.stringify(placed));
  const dots = assemble(reopened).dots;
  expect(dots).toHaveLength(378);
  for (const [i, p] of dots.entries()) {
    expect(p.x - dots[0].x).toBeCloseTo((centres[i].x - centres[0].x) / 2, 3);
    expect(p.y - dots[0].y).toBeCloseTo((centres[i].y - centres[0].y) / 2, 3);
    expect([p.ss, p.color, p.d]).toEqual([
      i % 2 ? 'SS10' : 'SS6',
      i % 2 ? '#ff0000' : '#ffffff',
      item.dots[i].d,
    ]);
  }
  const plan = productionPlan(reopened);
  expect(plan.errors).toEqual([]);
  const files = plan.files.filter((f) => f.name.includes('/strass/'));
  expect(files.reduce((n, f) => n + (f.data.match(/<circle\b/g)?.length ?? 0), 0)).toBe(378);
  expect(JSON.stringify(reopened)).not.toContain('candidates');
});

it('shows the same mixed-size widths regardless of page whitespace', () => {
  const dots = Array.from({ length: 100 }, (_, i) => ({
    x: 10 + 12 * (i % 10),
    y: 10 + 12 * Math.floor(i / 10),
    rgb: [252, 252, 252] as [number, number, number],
    diameter: i % 2 ? 3 : 2,
    uncertain: false,
  }));
  const { groups, indices } = groupDots(dots);
  const widths = (widthPx: number) =>
    reviewPlans(dots, indices, groups, { widthPx, heightPx: 180, name: 'Marginaler' }).map(
      (p) => p.item.width,
    );
  expect(widths(180)).toHaveLength(2);
  expect(widths(4096)).toEqual(widths(180));
});

it('uses both known physical dimensions on a rectified photograph', () => {
  const dots = [
    { x: 12, y: 4 },
    { x: 12, y: 232 },
  ].map((p) => ({ ...p, rgb: [251, 250, 248] as [number, number, number], diameter: 5, uncertain: false }));
  const { groups, indices } = groupDots(dots);
  const [measured] = reviewPlans(
    dots,
    indices,
    groups,
    { widthPx: 141, heightPx: 240, name: 'Kalibrering', measure: { width: 324, height: 550 } },
    324,
  );
  expect(measured.item.dots[1].y - measured.item.dots[0].y).toBeCloseTo((228 * 550) / 240, 5);
});
