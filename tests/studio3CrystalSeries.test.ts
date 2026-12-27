import { strFromU8, unzipSync } from 'fflate';
import { expect, it, vi } from 'vitest';
import { defaults, parametric, type Plan } from '../app/studio3/crystal/free/brief';
import {
  makeSeries,
  seriesPlan,
  garments,
  type GarmentId,
  type SeriesChoice,
} from '../app/studio3/crystal/free/series';
import { parseProject } from '../app/studio3/project';
import { productionPlan } from '../app/studio3/export';
import { assemble } from '../app/studio3/scene';

const plan: Plan = {
  seed: 3708,
  drawing: {
    title: 'Glöd',
    palette: ['#f96e98', '#fcce7d'],
    parts: [
      {
        ...parametric('path'),
        points: [
          [5, 8],
          [37, 27],
          [8, 68],
          [25, 98],
        ],
      },
      { ...parametric('star'), ink: 1, w: 31, h: 32, x: 67, count: 2 },
    ],
  },
  settings: {
    ...defaults,
    budget: 260,
    total: true,
    side: 'both',
    target: 'sketch',
    hand: 'right',
    width: 917,
  },
  trace: [
    { x: 106, y: 395 },
    { x: -80, y: 104 },
  ],
  zone: 'pR',
};
const selection: SeriesChoice = { models: Object.keys(garments) as GarmentId[], size: 'L', side: 'back' };
const signal = new AbortController().signal;

it('keeps the approved artwork and its limits but discards the old model placement', () => {
  const copy = seriesPlan(plan);
  expect(copy.settings).toEqual({
    ...plan.settings,
    target: 'auto',
    hand: 'both',
    side: 'current',
    width: undefined,
  });
  expect(copy.drawing).toEqual(plan.drawing);
  expect(copy.seed).toBe(plan.seed);
  expect(copy.trace).toBeUndefined();
  expect(copy.zone).toBeUndefined();
});

it('repaints every garment into a separate editable Studio 3 project with checked stone counts', async () => {
  const original = JSON.stringify(plan);
  const result = await makeSeries(plan, selection, signal);
  const files = unzipSync(result.data);
  expect(result.projects).toBe(selection.models.length);
  expect(Object.keys(files)).toHaveLength(result.projects);
  let total = 0;
  for (const model of selection.models) {
    const size = model === 'tote' || model === 'cap' ? 'Standard' : 'L';
    const data = strFromU8(files[garments[model] + '-' + size + '.studio3.json']);
    const p = parseProject(data);
    expect(p.garment).toMatchObject({ model, size, side: 'back' });
    expect(p.name).toContain(plan.drawing.title);
    expect(p.garment.photos).toBeUndefined();
    expect(p.layers.every((l) => l.side === 'back' && l.kind === 'dots' && !l.locked && !l.hidden)).toBe(
      true
    );
    const scene = assemble(p);
    expect(scene.errors).toEqual([]);
    expect(new Set(scene.dots.map((d) => d.color))).toEqual(new Set(plan.drawing.palette));
    expect(scene.dots.length).toBeLessThanOrEqual(plan.settings.budget);
    if (model === 'jeans') {
      expect(scene.dots.some((d) => d.x > scene.face.x)).toBe(true);
      expect(scene.dots.some((d) => d.x < scene.face.x)).toBe(true);
    }
    const checked = productionPlan(p);
    expect(checked.errors).toEqual([]);
    expect(checked.sheets.length).toBeGreaterThan(0);
    total += scene.dots.length;
  }
  expect(result.stones).toBe(total);
  expect(JSON.stringify(plan)).toBe(original);
});

it('supports one item on the front, and never saves a partial collection after cancellation', async () => {
  const result = await makeSeries(plan, { ...selection, models: ['hoodie'], side: 'front' }, signal);
  expect(result.projects).toBe(1);
  const project = parseProject(strFromU8(unzipSync(result.data)['Hoodie-L.studio3.json']));
  expect(project.garment.side).toBe('front');
  const controller = new AbortController();
  const progress = vi.fn(() => controller.abort());
  await expect(makeSeries(plan, selection, controller.signal, progress)).rejects.toMatchObject({
    name: 'AbortError',
  });
  expect(progress).toHaveBeenCalledOnce();
});

it('prevents duplicate archive entries and fails the collection on a blocked model', async () => {
  for (const models of [[], ['jeans', 'jeans'], ['__proto__']]) {
    await expect(makeSeries(plan, { ...selection, models: models as GarmentId[] }, signal)).rejects.toThrow(
      /Välj/
    );
  }
  const impossible = { ...plan, settings: { ...plan.settings, budget: 1 } };
  const partial = await makeSeries(impossible, { ...selection, models: ['tee'] }, signal);
  expect(partial.omissions[0]).toContain('T-shirt');
  await expect(makeSeries(impossible, { ...selection, models: ['tee', 'jeans'] }, signal)).rejects.toThrow(
    /Jeans/
  );
});

it('stops before packaging when a garment fits but the vinyl exceeds the production sheet', async () => {
  const foil: Plan = {
    ...plan,
    settings: { ...defaults, material: 'vinyl' },
    drawing: { ...plan.drawing, parts: [{ ...parametric('circle'), w: 92, h: 65 }] },
  };
  const tote: SeriesChoice = { ...selection, models: ['tote'], size: 'XL' };
  const valid = await makeSeries(foil, tote, signal);
  expect(valid.stones).toBe(0);
  const bag = parseProject(strFromU8(unzipSync(valid.data)['Tygkasse-Standard.studio3.json']));
  expect(bag.layers[0].material).toBe('vinyl');
  await expect(makeSeries(foil, { ...tote, models: ['tote', 'tee'] }, signal)).rejects.toThrow(
    /T-shirt · XL .*Vinylmotivet är för stort/
  );
});
