import { expect, it } from 'vitest';
import {
  createProject,
  add,
  alter,
  layerBase,
  holes,
  shape,
  parseProject,
  moveToModel,
} from '../app/studio3/project';
import {
  makeLayout,
  refitLayout,
  partName,
  pointBounds,
  validateLayout,
  needsFit,
  reserveArea,
  cutGuard,
} from '../app/studio3/parts/data';
import { ground } from '../app/studio3/preview/ground';
import { assemble, reduceConflicts } from '../app/studio3/scene';
import { eraseTrace } from '../app/studio3/drawing/model';
import { productionPlan } from '../app/studio3/export';
import { combineLayers } from '../app/studio3/layout/combine';

const g = {
  ...createProject().garment,
  measurement: { w: 450, h: 960 },
  label: { brand: 'Märke', size: 'M', name: 'Rak' },
};
const p = { ...createProject(), garment: g, layers: [] };
const d = holes.SS6;
it('marks the other model with the same brand and size for remeasurement', () => {
  const plan = makeLayout(g);
  expect(needsFit(plan, g)).toBe(false);
  expect(needsFit(plan, { ...g, side: 'front' })).toBe(false);
  expect(needsFit(plan, { ...g, label: { ...g.label, brand: 'Nytt märke' } })).toBe(false);
  const custom = { side: 'back' as const, label: 'Skydd', x: -95, y: 430, w: 85, h: 180, round: false };
  const changed = { ...g, measurement: { w: 460, h: 960 } };
  for (const reuse of [true, false]) {
    const next = refitLayout({ ...plan, keep: [...plan.keep, custom] }, changed, reuse);
    expect(next.keep).toEqual([...plan.keep, custom]);
    expect(needsFit(next, changed)).toBe(false);
  }
  for (const alt of [
    { ...g, label: { ...g.label, name: 'Vid' } },
    { ...g, measurement: { w: 460, h: 960 } },
  ])
    expect(needsFit(plan, alt)).toBe(true);
  expect(() => validateLayout({ ...plan, marks: [{ ...plan.marks[0], x: 0, y: 1 }] })).toThrow();
  expect(() =>
    validateLayout({ ...plan, keep: [{ ...plan.marks[0], round: true, h: -1, w: -1 }] }),
  ).toThrow();
  expect(() => validateLayout(plan)).not.toThrow();
});
it('assigns every centre to a single part and checks outer edges against a rivet', () => {
  const plan = makeLayout(g);
  const f = ground(g).face;
  expect(partName(plan, 'back', { x: f.x - 1, y: f.y }, f)).not.toBe(
    partName(plan, 'back', { x: f.x, y: f.y }, f),
  );
  const blocked = reserveArea(
    { ...plan, keep: [{ x: 0, y: f.h / 2, w: 10, h: 10, round: true, label: 'Nit', side: 'back' }] },
    'back',
    f,
  );
  expect(blocked({ x: f.x + 6, y: f.y, d })).toBeTruthy();
  expect(blocked({ x: f.x + 8, y: f.y, d })).toBeFalsy();
});
it('rejects a shifted disk touching a protected outline', () => {
  const protectedDisk = cutGuard(
    {
      x: 10,
      y: 0,
      reach: 0,
      rings: [
        [
          { x: 0, y: 0 },
          { x: 30, y: 0 },
          { x: 30, y: 30 },
          { x: 0, y: 30 },
        ],
      ],
    },
    1,
  );
  expect(protectedDisk({ x: 9, y: 5, d })).toBeTruthy();
  expect(protectedDisk({ x: 7, y: 5, d })).toBeFalsy();
});
it('blocks punched areas after reopening and moving the resulting dots', () => {
  const base = layerBase('dots', 'Rad', {
    width: 72 + d,
    dots: [-36, 36].map((x) => ({ x, y: 0, d, ss: 'SS6', color: '#eeeeee' })),
    y: 250,
  });
  const mask = layerBase('shape', 'Mask', { width: 60, y: 250, rings: [shape('square')] });
  const out = combineLayers(
    add({ ...p, garment: { ...g, model: 'boxy', size: 'M' } }, [base, mask]),
    ['l1', 'l2'],
    'punch',
  );
  const reopened = parseProject(JSON.stringify(out.p));
  const altered = alter(reopened, out.id, { x: 5 });
  expect(assemble(altered).errors.join()).toMatch(/utstans/i);
  expect(productionPlan(altered).files).toHaveLength(0);
  expect(assemble(reopened).errors.join()).not.toMatch(/utstans/i);
});
it('keeps both sides and both legs separated through the complete cut plan', () => {
  const panels = makeLayout(g);
  const project = add(
    { ...p, panels },
    (['front', 'back'] as const).map((side) => {
      const face = ground({ ...g, side }).face;
      return layerBase('fabric', 'Ben', {
        side,
        x: face.x,
        y: face.y,
        width: face.w,
        style: 'hex',
        limit: 5000,
        extra: 3,
        protection: { pockets: true, seams: true, mm: 6 },
      });
    }),
  );
  const reopened = parseProject(JSON.stringify(project));
  const plan = productionPlan(reopened);
  expect(plan.errors).toEqual([]);
  expect(plan.sides.every((s) => s.stoneCount > 10)).toBe(true);
  for (const side of ['Fram', 'Bak'])
    for (const part of ['vanster-ben', 'hoger-ben'])
      expect(plan.sheets.some((s) => s.name.includes(side + '/strass/' + part + '/'))).toBe(true);
  expect(plan.sheets.reduce((n, s) => n + s.count, 0)).toBe(plan.stock.reduce((n, s) => n + s.count, 0));
  expect(
    productionPlan(moveToModel(reopened, { ...g, label: { ...g.label, name: 'Ny' } })).files,
  ).toHaveLength(0);
});

import { proposeParts } from '../app/studio3/parts/design';
it('checks a measured two-sided denim job and rejects stale points', async () => {
  const result = await proposeParts(p, makeLayout(g), 'denim', '');
  expect(productionPlan(result).errors).toEqual([]);
  await expect(
    proposeParts({ ...p, garment: { ...g, model: 'boxy' } }, result.panels!, 'fit', ''),
  ).rejects.toThrow(/ändrats/);
});
it.each(['tee', 'boxy'])('projects sleeve lettering and a neck label onto %s', async (model) => {
  const top = {
    ...p,
    garment: {
      ...createProject().garment,
      model,
      size: 'M',
      measurement: { w: model === 'tee' ? 840 : 1060, h: 800 },
      label: { brand: 'Test', name: model, size: 'M' },
    },
  };
  const fit = makeLayout(top.garment);
  const arc = await proposeParts(top, fit, 'arc', 'RHINESTONE STUDIO');
  const total = await proposeParts(arc, fit, 'label', 'STUDIO');
  const plan = productionPlan(parseProject(JSON.stringify(total)));
  expect(plan.errors).toEqual([]);
  for (const part of ['vanster-arm', 'mitt', 'hoger-arm', 'nacke'])
    expect(
      plan.sheets.some((s) => s.name.includes('/strass/' + part + '/')),
      part,
    ).toBe(true);
  const single = productionPlan({ ...total, panels: { ...fit, split: false } });
  expect(single.errors).toEqual([]);
  expect(single.sheets.some((s) => s.name.includes('/strass/nacke/'))).toBe(true);
  expect(single.sheets.some((s) => !s.name.includes('/strass/nacke/'))).toBe(true);
});
it('refits the existing sleeve text when a larger model and new stations are accepted', async () => {
  const garment = {
    ...createProject().garment,
    model: 'boxy',
    measurement: { w: 840, h: 800 },
    size: 'M',
    label: { brand: 'Test', name: 'Vanlig', size: 'M' },
  };
  const one = await proposeParts({ ...p, garment }, makeLayout(garment), 'arc', 'RHINESTONE STUDIO');
  const two = moveToModel(one, {
    ...garment,
    label: { ...garment.label, name: 'Bred' },
    measurement: { w: 1060, h: 800 },
  });
  expect(productionPlan(two).files).toHaveLength(0);
  const fit = makeLayout(two.garment);
  const next = await proposeParts(two, fit, 'fit', '');
  const hidden = await proposeParts(alter(two, two.layers[0].id, { hidden: true }), fit, 'fit', '');
  expect(hidden.layers[0].hidden).toBe(true);
  expect(hidden.layers[0].width).toBeCloseTo(next.layers[0].width, 6);
  expect(productionPlan(alter(hidden, hidden.layers[0].id, { hidden: false })).errors).toEqual([]);
  expect(next.layers).toHaveLength(1);
  expect(next.layers[0].width).toBeGreaterThan(one.layers[0].width);
  const plan = productionPlan(next);
  expect(plan.errors).toEqual([]);
  for (const part of ['vanster-arm', 'mitt', 'hoger-arm'])
    expect(plan.sheets.some((s) => s.name.includes('/strass/' + part + '/'))).toBe(true);
  const retake = await proposeParts(next, fit, 'arc', 'RHINESTONE CLUB');
  expect(retake.layers).toHaveLength(1);
  expect(retake.layers[0].text).toBe('RHINESTONE CLUB');
});
it('applies active punch masks to later layers, and clips a full field', () => {
  const garment = { ...p.garment, model: 'boxy', size: 'M', measurement: { w: 840, h: 800 } };
  const punch = {
    x: 0,
    y: 0,
    reach: 0,
    rings: [
      [
        { x: -30, y: 220 },
        { x: 30, y: 220 },
        { x: 30, y: 280 },
        { x: -30, y: 280 },
      ],
    ],
  };
  const dot = { x: 0, y: 0, d, ss: 'SS6', color: '#ffffff' };
  const base = add({ ...p, garment }, [
    layerBase('dots', 'Skydd', { dots: [dot], x: 55, y: 250, width: d, punch }),
  ]);
  const other = add(base, [layerBase('dots', 'Annan', { dots: [dot], x: 0, y: 250, width: d })]);
  const locked = add(other, [
    layerBase('dots', 'Låst', { dots: [dot], x: 55, y: 250, width: d, locked: true }),
  ]);
  expect(() => reduceConflicts(locked)).toThrow(/utstansning/);
  expect(() =>
    eraseTrace(
      assemble(base),
      base,
      { ss: 'SS6', style: 'line', color: '#ffffff', extra: 0, pair: false, erase: true, radius: 4 },
      [{ x: 55, y: 250 }],
      base.layers[0].id,
    ),
  ).toThrow(/utstansning/);
  expect(productionPlan(other).errors.join()).toMatch(/utstans/);
  const field = add(base, [
    layerBase('fabric', 'Heltäckande', { width: 840, extra: 5, limit: 40000, style: 'hex' }),
  ]);
  const scene = assemble(field);
  expect(scene.dots.length).toBeGreaterThan(200);
  expect(scene.dots.some(cutGuard(punch, scene.dots.length))).toBe(false);
  expect(
    pointBounds(
      {
        ...makeLayout(garment),
        marks: [...makeLayout(garment).marks, { label: 'Fel', side: 'back', x: -415, y: 5 }],
      },
      garment,
    ),
  ).toMatch(/utanför/);
});
