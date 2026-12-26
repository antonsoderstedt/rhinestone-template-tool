import { expect, it } from 'vitest';
import { add, createProject, layerBase, parseProject, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { editDrawing, makeDrawing, storeDrawing, eraseTrace, type Pen } from '../app/studio3/drawing/model';
import { collisions } from '../src/lib/rhinestone-engine/studio3';

const blank: Project = { ...createProject(), layers: [] };
const scene = assemble(blank);
const pen: Pen = {
  style: 'smooth',
  ss: 'SS8',
  color: '#e2f1ff',
  extra: 0,
  pair: false,
  radius: 8,
  erase: false,
};
const path = [
  { x: -150, y: 200 },
  { x: -120, y: 292 },
  { x: -150, y: 390 },
];
const dot: Pen = { ...pen, tool: 'dot' };
const seam: Pen = { ...pen, tool: 'seam', bend: 10, rows: 2, edge: 6 };
it('reopens the three handles, side, rows and stone geometry exactly', () => {
  const first = makeDrawing(scene, seam, path);
  const stored = storeDrawing(blank, seam, first);
  const copy = parseProject(JSON.stringify(stored.p));
  const layer = copy.layers[0];
  expect(layer.drawing).toMatchObject({ tool: 'seam', rows: 2, edge: 6 });
  const edit = editDrawing(pen, layer);
  const again = makeDrawing(assemble(copy), edit, edit.draft!.points);
  expect(again.dots.length).toEqual(first.dots.length);
  again.dots.forEach((q, i) => {
    expect(q.x).toBeCloseTo(first.dots[i].x, 6);
    expect(q.y).toBeCloseTo(first.dots[i].y, 6);
  });
  const update = storeDrawing(
    copy,
    edit,
    makeDrawing(assemble(copy), { ...edit, rows: 1 }, edit.draft!.points)
  );
  expect(update.p.layers).toHaveLength(1);
  expect(update.p.layers[0].id).toEqual(layer.id);
  expect(assemble(update.p).dots.length).toBeLessThan(again.dots.length);
  expect(() => storeDrawing({ ...copy, layers: [{ ...layer, locked: true }] }, edit, again)).toThrow();
  expect(() =>
    parseProject(
      JSON.stringify({ ...copy, layers: [{ ...layer, drawing: { ...layer.drawing, rows: 100 } }] })
    )
  ).toThrow();
});
it('keeps manual strokes compatible with existing lettering paths and clears only colliding holes', () => {
  const drawn = makeDrawing(scene, { ...pen, tool: 'line' }, path);
  expect(drawn.layer?.kind).toEqual('stroke');
  const p = add(blank, [drawn.layer!]);
  const crossing = makeDrawing(assemble(p), { ...pen, tool: 'arc' }, [
    { x: -175, y: 245 },
    { x: -95, y: 245 },
  ]);
  expect(crossing.skipped).toBeGreaterThan(0);
  expect(collisions(assemble(add(p, [crossing.layer!])).dots, 0.5)).toEqual([]);
  const reject = makeDrawing(assemble(p), { ...pen, tool: 'arc', avoid: false }, [
    { x: -175, y: 245 },
    { x: -95, y: 245 },
  ]);
  expect(reject.layer).toBeUndefined();
});
it('accumulates painted stones, suggests the nearest free spot, and erases only on the chosen layer', () => {
  const first = storeDrawing(blank, dot, makeDrawing(scene, dot, [path[0]]));
  const batch = { ...dot, batch: first.p.layers[0], ss: 'SS12' };
  const shifted = makeDrawing(assemble(first.p), batch, [path[0]]);
  expect(shifted.shifted).toBe(true);
  const second = storeDrawing(first.p, batch, shifted);
  expect(second.p.layers.length).toBe(1);
  expect(assemble(second.p).dots.map((q) => q.ss)).toEqual(['SS8', 'SS12']);
  const third = storeDrawing(second.p, dot, makeDrawing(assemble(second.p), dot, [path[1]]));
  expect(third.p.layers.length).toBe(2);
  const result = eraseTrace(
    assemble(third.p),
    third.p,
    { ...pen, erase: true, selectedOnly: true, radius: 100 },
    [path[1]],
    third.id
  );
  expect(result.removed).toBe(1);
  expect(result.p.layers).toEqual(second.p.layers);
});
it('keeps a custom mirror axis through copy and rotation', () => {
  const input = { ...pen, pair: true, axis: 12, tool: 'oval' as const };
  const drawn = makeDrawing(scene, input, path.slice(0, 2));
  expect(drawn.dots.length).toBeGreaterThan(20);
  expect(drawn.dots.some((q) => Math.abs(q.x + drawn.dots[0].x - 2 * (scene.face.x + 12)) < 1e-6)).toBe(true);
  const copied = { ...drawn.layer!, rotation: 28, flip: true };
  const p = add(blank, [copied]);
  const edit = editDrawing(pen, p.layers[0]);
  const again = makeDrawing(assemble(p), edit, edit.draft!.points);
  expect(again.dots).toHaveLength(assemble(p).dots.length);
  assemble(p).dots.forEach((q, i) => expect(q.x).toBeCloseTo(again.dots[i].x, 6));
});
it('blocks editing a protected or stale source', () => {
  expect(() => editDrawing(pen, layerBase('shape', 'test'))).toThrow();
});

it('keeps a snapped vertical row editable on export', () => {
  const row = makeDrawing(
    scene,
    { ...pen, tool: 'line' },
    [
      { x: 0, y: 80 },
      { x: 1, y: 120 },
    ],
    true
  );
  expect(row.layer?.width).toBeCloseTo(Math.hypot(1, 40));
  expect(() => parseProject(JSON.stringify(add(blank, [row.layer!])))).not.toThrow();
});

it('preserves masked sections across an erase and regeneration', () => {
  const row = makeDrawing(scene, seam, path);
  const { p } = storeDrawing(blank, seam, row);
  const point = assemble(p).dots[5];
  const cleared = eraseTrace(assemble(p), p, { ...pen, erase: true }, [point], '');
  expect(cleared.removed).toBeGreaterThan(0);
  const copy = parseProject(JSON.stringify(cleared.p));
  const edit = editDrawing(pen, copy.layers[0]);
  const after = makeDrawing(assemble(copy), edit, edit.draft!.points);
  expect(after.dots).toHaveLength(assemble(copy).dots.length);
  expect(after.dots.every((q) => Math.hypot(q.x - point.x, q.y - point.y) > pen.radius)).toBe(true);
});

it('keeps the original freehand trace after accepting a held shape', () => {
  const raw = Array.from({ length: 16 }, (_, i) => ({ x: -80 + 5 * i, y: 300 + Math.sin(i) }));
  const tool = { ...pen, tool: 'line' as const };
  const row = makeDrawing(scene, tool, [raw[0], raw.at(-1)!], false, raw);
  const stored = storeDrawing(blank, tool, row);
  const copy = parseProject(JSON.stringify(stored.p));
  const edit = editDrawing(pen, copy.layers[0]);
  expect(edit.draft?.original).toHaveLength(16);
});
