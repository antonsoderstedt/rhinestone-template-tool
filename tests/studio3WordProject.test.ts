import { expect, it } from 'vitest';
import { assemble } from '../app/studio3/scene';
import { initialDesign } from '../app/studio3/alphabets/data';
import { seamProposal, splitProposal, type WordInput } from '../app/studio3/alphabets/wordModel';
import { add, alter, layerBase, createProject, parseProject, type Project } from '../app/studio3/project';
import { productionPlan } from '../app/studio3/export';
const blank: Project = {
  ...createProject(),
  garment: { model: 'boxy', size: 'XL', tone: '#442831', side: 'back' },
  layers: [],
};
const parts = [...'LILLY'].map((character) => ({ character, count: 3 }));
const dots = parts.flatMap((_, i) =>
  [
    { x: i * 9, y: -4 },
    { x: i * 9, y: 0 },
    { x: i * 9 + 4, y: 0 },
  ].map((q, j) => ({ ...q, d: 2.54, ss: 'SS6', channel: j })),
);
const input: WordInput = { p: blank, id: '', design: initialDesign, parts, dots };
const seam = {
  guide: [
    { x: -50, y: 0 },
    { x: 0, y: 12 },
    { x: 50, y: 0 },
  ],
  reverse: false,
  start: 0,
  anchor: 'middle' as const,
  tilt: 100,
  offset: 0,
};
const center = { x: 0, y: 255 };
const inspect = (p: Project) =>
  assemble(p)
    .dots.map((v) => [v.x.toFixed(4), v.y.toFixed(4), v.d, v.color].join('/'))
    .sort();
it('applies a curved word and splits five transformed physical letters without moving, losing or recolouring a hole', () => {
  const placed = seamProposal(input, seam, center);
  expect(placed.blocked).toBeUndefined();
  expect(placed.scene.dots).toHaveLength(15);
  const restored = alter(parseProject(JSON.stringify(placed.p)), placed.id, { rotation: 33, flip: true });
  const design = restored.layers[0].letterDesign!;
  const again = seamProposal({ ...input, p: restored, id: placed.id, design }, design.seam!, {
    x: restored.layers[0].x,
    y: restored.layers[0].y,
  });
  expect(inspect(again.p)).toEqual(inspect(restored));
  const next = splitProposal({ ...input, p: restored, id: placed.id, design }, center);
  expect(next.ids.length).toBe(5);
  expect(next.p.layers[0].hidden).toBe(true);
  expect(next.p.layers.slice(1).every((l) => !l.letterDesign && l.dots?.length === 3)).toBe(true);
  expect(inspect(next.p)).toEqual(inspect(restored));
  const plan = productionPlan(parseProject(JSON.stringify(next.p)));
  expect(plan.errors).toEqual([]);
  expect(
    plan.files
      .filter((f) => f.name.includes('/strass/'))
      .reduce((n, f) => n + (f.data.match(/<circle\b/g)?.length ?? 0), 0),
  ).toBe(15);
  expect(() =>
    splitProposal(
      { ...input, p: alter(restored, placed.id, { locked: true }), id: placed.id, design },
      center,
    ),
  ).toThrow();
});
it('hides a selected real stroke only in the checked proposal', () => {
  const p = add(blank, [layerBase('stroke', 'Båge', { width: 100, x: 0, y: 250, rings: [seam.guide] })]);
  const result = seamProposal({ ...input, p }, seam, center, p.layers[0].id);
  expect(p.layers[0].hidden).toBe(false);
  expect(result.p.layers[0].hidden).toBe(true);
  expect(result.blocked).toBeUndefined();
  expect(() =>
    seamProposal({ ...input, p: alter(p, p.layers[0].id, { locked: true }) }, seam, center, p.layers[0].id),
  ).toThrow();
  const conflict = seamProposal({ ...input, p: result.p }, seam, center);
  expect(conflict.blocked).toBeTruthy();
});
it('respects an explicit limit for fitted and separate words', () => {
  const reduced = { ...input, design: { ...input.design, budget: 14 } };
  expect(() => seamProposal(reduced, seam, center)).toThrow(/stenbudget/);
  expect(() => splitProposal(reduced, center)).toThrow(/stenbudget/);
});
