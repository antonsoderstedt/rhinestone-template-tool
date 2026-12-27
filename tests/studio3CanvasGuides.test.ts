import { describe, expect, it } from 'vitest';
import { magnet, targets } from '../app/studio3/drawing/snap';
import { add, createProject, layerBase, shape, type Layer } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { ground, type Zone } from '../app/studio3/preview/ground';

const square = (x: number, y: number, overrides: Partial<Layer> = {}) =>
  layerBase('shape', 'Kvadrat', {
    side: 'back',
    x,
    y,
    rings: [shape('square')],
    width: 40,
    material: 'vinyl',
    ...overrides,
  });
function setup(layers: Layer[], mirror = false) {
  const p = add(
    { ...createProject(), garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' }, layers: [] },
    layers
  );
  p.layers.forEach((layer, i) => {
    layer.group = layers[i].group;
  });
  const { face } = ground(p.garment);
  const context = targets(assemble(p).entries, p.layers[0], mirror);
  return { context, face, l: p.layers[0] };
}
const face = { x: 10, y: 400 };
const zone: Zone = ['Bröst', 65, 235, 70, 50];
describe('Studio 3 canvas guides', () => {
  it('snaps to both garment axes independently and allows Alt or the magnet switch to bypass all guides', () => {
    const { context } = setup([square(-50, 50)]);
    const where = { x: 13, y: 170 };
    expect(magnet(where, context, face, [], 5)).toMatchObject({
      x: 10,
      y: 170,
      guides: [{ axis: 'x', value: 10 }],
    });
    expect(magnet({ x: -26, y: 396 }, context, face, [], 5)).toMatchObject({
      x: -26,
      y: 400,
      guides: [{ axis: 'y', value: 400 }],
    });
    expect(magnet(where, context, face, [], 0)).toEqual({ ...where, guides: [] });
    expect(magnet(where, context, face, [], 2)).toEqual({ ...where, guides: [] });
  });
  it('uses the nearest zone and identifies its centre', () => {
    const { context } = setup([square(-50, 50)]);
    expect(magnet({ x: 66, y: 236 }, context, face, [['Rygg', 68, 235, 70, 50], zone], 5)).toMatchObject({
      x: 65,
      y: 235,
      name: 'Bröst',
      guides: [
        { axis: 'x', value: 65 },
        { axis: 'y', value: 235 },
      ],
    });
  });
  it('matches physical edges and centres of rotated artwork and ignores hidden and opposite side artwork', () => {
    const { context } = setup([
      square(50, 70),
      square(140, 290, { rotation: 45, locked: true }),
      square(66, 101, { hidden: true }),
      square(66, 101, { side: 'front' }),
    ]);
    expect(context.others).toHaveLength(1);
    const edge = magnet({ x: 130, y: 170 }, context, face, [], 5);
    expect(edge.x).toBeCloseTo(140 - 20 * Math.SQRT2 + 20);
    expect('value' in edge.guides[0] && edge.guides[0].value).toBeCloseTo(140 - 20 * Math.SQRT2);
    expect(magnet({ x: -120, y: 293 }, context, face, [], 5)).toMatchObject({ y: 290 });
  });
  it('keeps a group together without targeting its own members', () => {
    const { context } = setup([
      square(100, 100, { group: 'g1' }),
      square(160, 100, { group: 'g1' }),
      square(50, 250, { group: 'g1', locked: true }),
    ]);
    expect(context.others).toHaveLength(1);
    // Group centre is 30 mm to the right of the grabbed motif.
    expect(magnet({ x: -23, y: 100 }, context, face, [], 5)).toMatchObject({ x: -20, y: 100 });
  });
  it('snaps the dragged reflection in garment coordinates and returns the primary layer position', () => {
    const { context, face } = setup([square(-50, 100, { pair: true }), square(120, 170)], true);
    const center = 2 * face.x - 120;
    expect(magnet({ x: center + 3, y: 100 }, context, face, [], 5)).toMatchObject({
      x: center,
      guides: [{ axis: 'x', value: 120 }],
    });
  });
  it('offers equal gaps between neighbours with visible measurements', () => {
    const { context } = setup([square(90, 60), square(20, 170), square(170, 170)]);
    expect(magnet({ x: 92, y: 170 }, context, face, [], 5)).toMatchObject({
      x: 95,
      guides: [
        {
          axis: 'x',
          gap: 35,
          spans: [
            [40, 75],
            [115, 150],
          ],
        },
        { axis: 'y', value: 170 },
      ],
    });
  });
});
