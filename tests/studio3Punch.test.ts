import { describe, expect, it } from 'vitest';
import { productionPlan } from '../app/studio3/export';
import { combineLayers } from '../app/studio3/layout/combine';
import { add, createProject, holes, layerBase, parseProject, shape, type Layer, type Stone } from '../app/studio3/project';
import { assemble, dotBounds } from '../app/studio3/scene';

const stone = (x: number, y = 0, ss = 'SS6', d = holes[ss]): Stone => ({ x, y, ss, d, color: '#ad65c7' });
const row = (dots: Stone[]) => layerBase('dots', 'Rad', { y: 250, width: dotBounds(dots).w, dots });
const square = (extra: Partial<Layer> = {}) =>
  layerBase('shape', 'Kvadrat', { width: 60, y: 250, rings: [shape('square')], ...extra });

function sample(dots: Stone[], mask = square(), reach = 0) {
  const original = add(
    { ...createProject(), garment: { model: 'boxy', size: 'XL', tone: '#363348', side: 'back' }, layers: [] },
    [row(dots), mask]
  );
  const result = combineLayers(original, ['l2', 'l1'], 'punch', reach);
  const reopened = parseProject(JSON.stringify(result.p));
  expect(reopened.layers.slice(0, 2)).toEqual(original.layers.map(l => ({ ...l, hidden: true })));
  const scene = assemble(reopened);
  expect(scene.errors).toEqual([]);
  return { reopened, xs: scene.dots.map(d => d.x) };
}

describe('Stansa ut · hela skärhålet', () => {
  it.each([2.44, 2.49, 2.54, 2.59, 2.64])('keeps the 60 mm area clear in the SS6 SVG at %s mm', diameter => {
    const { reopened, xs } = sample([-36, -30.5, -15, 0, 15, 30.5, 36].map(x => stone(x)));
    expect(xs).toEqual([-36, 36]);
    const plan = productionPlan(reopened, { SS6: diameter });
    expect(plan.errors).toEqual([]);
    expect(plan.sheets).toHaveLength(1);
    const svg = plan.files.find(file => file.name === plan.sheets[0].name)!.data;
    const circles = [...svg.matchAll(/<circle\b[^>]*\bcx="([^"]+)"[^>]*\br="([^"]+)"/g)];
    expect(circles.map(match => Number(match[1]))).toEqual(xs);
    for (const [, x, radius] of circles) {
      expect(Number(radius)).toBe(diameter / 2);
      expect(Math.abs(Number(x)) - Number(radius)).toBeGreaterThanOrEqual(30);
    }
  });

  it('reserves the widest selectable hole per stone, or its actual diameter if larger', () => {
    const { xs } = sample([
      stone(31.3, -24), // Clears the default hole, but not the largest trial.
      stone(31.4, -12),
      stone(32, 0, 'SS20'),
      stone(33, 12, 'SS20'),
      stone(32.5, 24, 'SS6', 6),
    ]);
    expect(xs).toEqual([31.4, 33]);
  });

  it('leaves room for rounding at the tangent without discarding nearby clear holes', () => {
    const { xs } = sample([stone(31.32, -10), stone(31.321, 0), stone(31.325, 10)]);
    expect(xs).toEqual([31.325]);
  });

  it('checks curved or rotated outlines, corners and inner openings instead of just a bounding box', () => {
    const hole = shape('square').map(({ x, y }) => ({ x: x / 3, y: y / 3 }));
    const mask = square({ material: 'vinyl', rings: [shape('square'), hole] });
    // The two corner points are on opposite sides of the circular clearance.
    const { xs } = sample([stone(0), stone(8.7), stone(-31, 31), stone(30.9, 30.9)], mask);
    expect(xs).toEqual([0, -31]);
    expect(sample([stone(-44), stone(43.5)], square({ rotation: 45 })).xs).toEqual([-44]);
    expect(sample([stone(-22, 22), stone(23, 23)], square({ rings: [shape('round')] })).xs).toEqual([23]);
  });

  it('reserves both trial diameters and the extra reach for a dot mask', () => {
    const mask = row([stone(0, 0, 'SS10')]);
    const dots = [stone(-7), stone(-3.56), stone(3.7), stone(8)];
    expect(sample(dots, mask).xs).toEqual([-7, 3.7, 8]);
    expect(sample(dots, mask, 1).xs).toEqual([-7, 8]);
  });

  it('preserves a fully clear row and reports an empty result if every hole crosses the mask', () => {
    expect(sample([stone(-32), stone(32)]).xs).toEqual([-32, 32]);
    expect(() => sample([stone(-30.5), stone(30.5)])).toThrow(/tomt/);
  });
});
