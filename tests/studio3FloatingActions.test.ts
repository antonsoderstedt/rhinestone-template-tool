import { it, expect } from 'vitest';
import { actionPlacement, overlayPlacement } from '../app/studio3/actionPlacement';
import { targets } from '../app/studio3/drawing/snap';
import { assemble } from '../app/studio3/scene';
import { add, createProject, layerBase, shape } from '../app/studio3/project';

it('leaves a neighbouring layer visible when space for the dimension label is taken', () => {
  const layers = [350, 430].map((y) =>
    layerBase('shape', 'Kvadrat', {
      x: 0,
      y,
      width: 60,
      material: 'vinyl',
      rings: [shape('square')],
    })
  );
  const p = add({ ...createProject(), layers: [] }, layers);
  const scene = assemble(p);
  const { dimensions, actions } = overlayPlacement({
    entries: scene.entries,
    ids: [p.layers[0].id],
    size: { w: 690, h: 730 },
    dx: 345,
    dy: 0,
    scale: 1,
    axis: 0,
    count: 3,
  });
  expect(dimensions).toBeDefined();
  expect(actions).toBeDefined();
  expect(dimensions!.y).toBeLessThan(315);
  const gap = Math.max(Math.abs(dimensions!.y - actions!.y) - 35, Math.abs(dimensions!.x - actions!.x) - 120);
  expect(gap).toBeGreaterThan(0);
});

it('keeps floating buttons outside artwork, handles, dimensions, rulers and zoom controls', () => {
  const size = { w: 390, h: 570 };
  const selected = { x: 100, y: 159, w: 120, h: 82 };
  const other = { x: 262, y: 159, w: 80, h: 82 };
  const pill = { x: 100, y: 225, w: 124, h: 26 };
  const bar = actionPlacement(size, [selected], [other, pill], 3);
  expect(bar).toBeDefined();
  expect(bar!.x - bar!.w / 2).toBeGreaterThan(21);
  expect(bar!.x + bar!.w / 2).toBeLessThan(390);
  expect(bar!.y - bar!.h / 2).toBeGreaterThan(70);
  expect(bar!.y + bar!.h / 2).toBeLessThan(500);
  for (const b of [selected, other, pill]) {
    const gapX = Math.abs(bar!.x - b.x) - (bar!.w + b.w) / 2;
    const gapY = Math.abs(bar!.y - b.y) - (bar!.h + b.h) / 2;
    expect(Math.max(gapX, gapY)).toBeGreaterThan(0);
  }
  expect(actionPlacement(size, [{ x: 180, y: 300, w: 390, h: 570 }], [], 2)).toBeUndefined();
});

it('snaps a temporary multiple selection as one box and keeps other targets available', () => {
  const p = createProject();
  const layers = p.layers.slice(1);
  const scene = assemble({ ...p, layers });
  const ids = [layers[0].id, layers[1].id];
  const context = targets(scene.entries, layers[0], false, ids);
  expect(context.others).toHaveLength(2);
  expect(context.box!.h).toBeGreaterThan(layers[1].y - layers[0].y);
  const mirror = targets(scene.entries, layers[1], true, ids);
  expect(mirror.box!.h).toBeCloseTo(context.box!.h);
  expect(mirror.box!.x).toBeCloseTo(-context.box!.x);
});
