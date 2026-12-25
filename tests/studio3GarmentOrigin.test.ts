import { it, expect } from 'vitest';
import { sizeFor } from '../studio2/wardrobe';
import { add, createProject, layerBase, shape, nice, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { ground, type Garment } from '../app/studio3/preview/ground';
import { productionPlan } from '../app/studio3/export';
import { transfer } from '../app/studio3/production/collection';

it('prints a centred placement without a minus sign after rounding', () => {
  expect(nice(-0.0004, 2)).toBe('0');
  expect(nice(-0.005, 2)).toBe('−0,01');
});

const garment = (model: string): Garment => ({ model, size: sizeFor(model), side: 'back', tone: '#020202' });
const blank = (g: Garment): Project => ({ ...createProject(), layers: [], garment: g });
const square = (x: number, y: number, width = 40) =>
  layerBase('shape', 'Test', { material: 'vinyl', rings: [shape('square')], x, y, width, side: 'back' });

it.each(['tote', 'hoodie'])(
  'measures the calibrated %s from the actual top edge for both kinds of sheets',
  (model) => {
    const g = garment(model);
    g.photos = {
      back: {
        src: 'data:image/png;base64,YQ==',
        w: 400,
        h: 600,
        aspect: 2 / 3,
        points: [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      },
    };
    const { face } = ground(g);
    const p = add(blank(g), [
      square(face.x, face.y),
      layerBase('dots', 'Sten', {
        x: face.x,
        y: face.y + 50,
        side: 'back',
        width: 2.54,
        dots: [{ x: 0, y: 0, d: 2.54, ss: 'SS6', color: '#123456' }],
      }),
    ]);
    const plan = productionPlan(p);
    expect(plan.errors).toEqual([]);
    expect(plan.sides[1].placements[0]).toMatchObject({ x: 0, y: 300 });
    const info = JSON.parse(plan.files.find((f) => f.name.endsWith('placering-mm.json'))!.data);
    expect(info.face).toMatchObject({ x: 0, y: 300 });
    expect(info.face.rings[0][0]).toEqual([-200, 0]);
    expect(info.placements).toEqual(plan.sides[1].placements);
    expect(info.dots[0]).toMatchObject({ x: 0, y: 350 });
    expect(info.vinyl[0].rings[0][0].y).toBeCloseTo(280);
    for (const sheet of info.sheets) {
      expect(sheet.x).toBeCloseTo(0, 2);
      expect(sheet.y).toBeCloseTo(sheet.material === 'vinyl' ? 300 : 350, 2);
    }
    expect(plan.files.find((f) => f.name === 'LAS-MIG.txt')!.data).toContain('mitt X 0, Y 300 mm');
  }
);

it('transfers both shoulders symmetrically around the back of the hoodie', () => {
  const g = garment('tee');
  const [, x, y] = ground(g).zones.topL;
  for (const material of ['stone', 'vinyl'] as const) {
    const p = add(blank(g), [{ ...square(x, y), material, pair: true }]);
    const target = transfer(p, garment('hoodie'), 'auto');
    const { face, zones } = ground(target.garment);
    const plan = productionPlan(target);
    // Both vinyl shoulders of the same colour would span > 287 mm. The offset
    // is still inspectable but only the tiled stone version may be exported.
    if (material === 'vinyl') expect(plan.errors.join()).toMatch(/Vinylmotivet är för stort/);
    else expect(plan.errors).toEqual([]);
    const [left, right] = plan.sides[1].placements;
    expect(left.x).toBeCloseTo(zones.topL[1] - face.x, 1);
    expect(right.x).toBeCloseTo(zones.topR[1] - face.x, 1);
  }
});

it('rejects a vinyl shape enclosing the back opening of a cap, also in a collection', () => {
  const source = add(blank(garment('beanie')), [square(0, 84, 80)]);
  expect(assemble(source).errors).toEqual([]);
  const p = transfer(source, garment('cap'), 'exact');
  expect(assemble(p).errors.join()).toMatch(/Vinyl utanför/);
  expect(productionPlan(p).files).toEqual([]);
});
