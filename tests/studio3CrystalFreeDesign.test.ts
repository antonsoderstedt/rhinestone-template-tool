import { expect, it } from 'vitest';
import {
  createProject,
  parseProject,
  commit,
  historyOf,
  past,
  add,
  layerBase,
  gap,
  type Project,
} from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { productionPlan } from '../app/studio3/export';
import { defaults, interpret, manualDrawing, parametric, type Plan } from '../app/studio3/crystal/free/brief';
import { createDesign } from '../app/studio3/crystal/free/compose';
import { refine, vary } from '../app/studio3/crystal/free/revise';
const current = createProject();
const empty = { ...current, layers: [] };
const context = (p: Project = current) => ({ p, scene: assemble(p), id: p.layers[0]?.id ?? '' });
const make = (t: string): Plan => ({ settings: interpret(t), drawing: manualDrawing(t, []), seed: 1024 });
const initial = make('Skapa slingor med stjärnor och fjärilar på båda byxbenen. Max 800 nya stenar');
it('fits the actual garment around untouched layers, reopens and exports, undoes in one step', () => {
  const ctx = context();
  const q = createDesign(ctx, initial);
  expect(q.count).toBeGreaterThan(200);
  expect(q.count).toBeLessThanOrEqual(800);
  expect(q.stats.missing).toEqual([]);
  expect(q.blocked).toBeFalsy();
  expect(q.stats.minimumGap!).toBeGreaterThanOrEqual(gap - 1e-7);
  expect(q.p.layers.slice(0, 4)).toEqual(current.layers);
  expect(past(commit(historyOf(current), q.p)).present).toBe(current);
  const saved = parseProject(JSON.stringify(q.p));
  expect(assemble(saved).dots).toEqual(q.scene.dots);
  const production = productionPlan(saved);
  expect(production.errors).toEqual([]);
  expect(production.stock.reduce((n, r) => n + r.count, 0)).toBe(q.stats.total);
  expect(q.added).toEqual(createDesign(ctx, initial).added);
});
it('creates five different plans and edits only the right side with asymmetry', () => {
  const ctx = context(empty);
  const variants = Array.from({ length: 5 }, (_, i) => createDesign(ctx, vary(initial, i)));
  expect(new Set(variants.map((q) => JSON.stringify(q.added))).size).toBe(5);
  for (const q of variants) expect(q.blocked).toBeFalsy();
  const q = createDesign(ctx, refine(initial, 'Gör högra benet lite mer asymmetriskt')!);
  expect(q.added.filter((l) => l.x < 0)).toEqual(variants[0].added.filter((l) => l.x < 0));
  expect(q.added.filter((l) => l.x > 0)).not.toEqual(variants[0].added.filter((l) => l.x > 0));
});
it('counts both existing sides and never silently exceeds a limited supply', () => {
  const ctx = context();
  const both = {
    ...initial,
    settings: {
      ...initial.settings,
      side: 'both' as const,
      total: true,
      budget: ctx.scene.dots.length + 459,
    },
  };
  const q = createDesign(ctx, both);
  expect(q.stats.total).toBeLessThanOrEqual(both.settings.budget);
  expect(new Set(q.added.map((l) => l.side)).size).toBe(2);
  expect(q.blocked).toBeFalsy();
  expect(() => createDesign(ctx, refine(both, 'Jag har bara 20 stenar hemma')!)).toThrow(/redan/);
  expect(() => createDesign(ctx, refine(initial, 'Gör den 800 mm bred')!)).toThrow(/rymmer/);
});
it('respects a lasso, negative space and a mixed size list', () => {
  const trace = [
    { x: -155, y: 420 },
    { x: -45, y: 420 },
    { x: -45, y: 620 },
    { x: -155, y: 620 },
  ];
  const d = make('all over SS6 och SS10');
  const q = createDesign(context(empty), {
    ...d,
    trace,
    settings: { ...d.settings, target: 'lasso' },
    drawing: {
      ...d.drawing,
      parts: [
        { ...parametric('field'), w: 100, h: 100 },
        { ...parametric('void'), w: 55, h: 46 },
      ],
    },
  });
  expect(q.blocked).toBeFalsy();
  expect(new Set(q.scene.dots.map((l) => l.ss))).toEqual(new Set(['SS6', 'SS10']));
  for (const dot of q.scene.dots) {
    expect(Math.abs(dot.x + 100) + dot.d / 2).toBeLessThanOrEqual(55.001);
    expect(Math.abs(dot.y - 520) + dot.d / 2).toBeLessThanOrEqual(100.001);
    expect(Math.hypot(dot.x + 100, dot.y - 520)).toBeGreaterThan(16);
  }
});
it('follows an explicit sketch without damaging a selected layer', () => {
  const t = make('en slinga längs min linje');
  const trace = [
    { x: -100, y: 410 },
    { x: -85, y: 490 },
    { x: -120, y: 560 },
  ];
  const q = createDesign(context(), { ...t, trace });
  expect(q.blocked).toBeFalsy();
  expect(q.count).toBeGreaterThan(20);
  expect(q.p.layers[0]).toBe(current.layers[0]);
  const p = add(empty, [
    layerBase('stroke', 'Linje', { x: -100, y: 530, width: 35, rings: [trace], locked: true }),
  ]);
  expect(() => createDesign(context(p), t)).toThrow(/olåst/);
});
it('keeps hybrid HTV and strass as separately editable, exportable geometry', () => {
  const plan = make('Skapa en stjärna av svart HTV med silverkristaller på vänster byxben');
  const q = createDesign(context(empty), plan);
  expect(q.blocked).toBeFalsy();
  expect(q.count).toBeGreaterThan(10);
  expect(new Set(q.added.map((l) => l.material))).toEqual(new Set(['stone', 'vinyl']));
  expect(productionPlan(q.p).errors).toEqual([]);
  expect(parseProject(JSON.stringify(q.p)).layers).toEqual(q.p.layers);
  expect(() =>
    createDesign(context(empty), { ...make('en slinga'), settings: { ...defaults, material: 'vinyl' } })
  ).toThrow(/sluten/);
});

it('subtracts enclosed negative space from actual HTV paths before export', () => {
  for (const material of ['hybrid', 'vinyl'] as const) {
    const settings = { ...defaults, material, hand: 'left' as const };
    const q = createDesign(context(empty), {
      seed: 1024,
      settings,
      drawing: {
        title: 'Ring',
        palette: ['#ffeedd'],
        parts: [parametric('circle'), { ...parametric('void'), w: 27, h: 30 }],
      },
    });
    expect(q.scene.vinyl[0].rings.length).toBe(2);
    const prod = productionPlan(q.p);
    expect(prod.errors).toEqual([]);
    expect(prod.files.some((f) => f.name.includes('speglad') && (f.data.match(/M/g)?.length ?? 0) > 1)).toBe(
      true
    );
  }
});
it('checks protected pockets after saving and applying measured hole sizes', () => {
  const plan = make('En slinga längs min linje');
  const q = createDesign(context(empty), {
    ...plan,
    trace: [
      { x: -125.45, y: 253.5255 },
      { x: -85.45, y: 253.5255 },
    ],
  });
  const p = parseProject(JSON.stringify(q.p));
  expect(productionPlan(p).errors).toEqual([]);
  expect(productionPlan(p, { SS6: 2.64 }).errors.join()).toMatch(/söm eller ficka/);
});
it('limits the cut width after rotation and preserves the offset of each line in a pair', () => {
  for (const w of [12, 50]) {
    const plan = make('En slinga ' + w + ' mm bred på vänster byxben');
    expect(createDesign(context(empty), plan).added[0].width).toBeLessThanOrEqual(w + 0.0001);
  }
  const t = make('En slinga längs min linje');
  const q = createDesign(context(empty), {
    ...t,
    trace: [
      { x: -100, y: 420 },
      { x: -100, y: 545 },
    ],
    drawing: { ...t.drawing, parts: [25, 75].map((x) => ({ ...parametric('flow'), x, w: 20, h: 100 })) },
  });
  expect(q.added.length).toBe(2);
  expect(q.added[0].x).toBeLessThan(q.added[1].x - 10);
});
