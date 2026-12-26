import { expect, it } from 'vitest';
import { paint } from '@/src/lib/rhinestone-engine/studio3/paint';
import { collisions } from '@/src/lib/rhinestone-engine/studio3/spacing';
import type { Paint } from '@/src/lib/rhinestone-engine/studio3/composition';
import { gap, holes } from '../app/studio3/project';
import { parametric } from '../app/studio3/crystal/free/brief';

const input: Paint = {
  frame: { x: 10, y: 20, w: 110, h: 130 },
  color: '#ffffff',
  seed: 77,
  gap,
  sizes: [{ ss: 'SS6', d: holes.SS6 }],
  limit: 3000,
  fade: 'none',
  part: { ...parametric('radial'), turns: 8 },
  layout: { ringStep: 5, centreStone: true },
};

it('keeps an exact ring pitch, optional centre and rotational balance for physical stones', () => {
  const { dots } = paint(input);
  expect(collisions(dots, gap)).toEqual([]);
  const byRadius = new Map<number, typeof dots>();
  for (const d of dots) {
    const radius = +Math.hypot(d.x - 10, d.y - 20).toFixed(6);
    const list = byRadius.get(radius) ?? [];
    list.push(d);
    byRadius.set(radius, list);
  }
  expect([...byRadius.keys()].sort((a, b) => a - b)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40]);
  for (const row of byRadius.values()) {
    expect(row.reduce((s, p) => s + p.x - 10, 0)).toBeCloseTo(0);
    expect(row.reduce((s, p) => s + p.y - 20, 0)).toBeCloseTo(0);
  }
  expect(paint({ ...input, layout: { ringStep: 5 } }).dots.length).toBe(dots.length - 1);
  expect(paint({ ...input, limit: 50 }).dots).toHaveLength(50);
});

it('keeps a constant row gap along a straight guide, and follows waves on a seam', () => {
  const line: Paint = {
    ...input,
    frame: {
      ...input.frame,
      guide: [
        { x: 10, y: 0 },
        { x: 10, y: 130 },
      ],
    },
    part: { ...parametric('flow'), h: 100 },
    layout: { rows: 3, rowStep: 6 },
  };
  const { dots } = paint(line);
  expect([...new Set(dots.map((d) => d.x))].sort((a, b) => a - b)).toEqual([4, 10, 16]);
  const curve = paint({
    ...line,
    layout: { rows: 2, rowStep: 6, wave: 5 },
    sizes: [...line.sizes, { ss: 'SS10', d: holes.SS10 }],
  });
  expect(collisions(curve.dots, gap)).toEqual([]);
  expect(new Set(curve.dots.map((d) => d.x)).size).toBeGreaterThan(10);
  expect(new Set(curve.dots.map((d) => d.ss)).size).toBe(2);
});
it('rejects invalid distances and unbounded loops in optional pattern parameters', () => {
  for (const layout of [
    { ringStep: 0 },
    { ringStep: 1 },
    { ringStep: NaN },
    { rows: 300, rowStep: 5 },
    { rows: 2, rowStep: -0.1 },
  ]) {
    expect(() => paint({ ...input, layout })).toThrow();
  }
});

import { add, alter, createProject, layerBase, parseProject, type Project } from '../app/studio3/project';
import { productionPlan } from '../app/studio3/export';
import { assemble } from '../app/studio3/scene';
import { createDesign } from '../app/studio3/crystal/free/compose';
import { defaults, manualDrawing } from '../app/studio3/crystal/free/brief';
import { editPattern, readPattern } from '../app/studio3/pattern/edit';
import { buildPattern, sample, savedSamples } from '../app/studio3/pattern/build';

const blank: Project = { ...createProject(), layers: [] };
const ctx = (p: Project) => ({ p, scene: assemble(p), id: '' });
const reopen = (p: Project) => parseProject(JSON.stringify(p));
const wave = () =>
  createDesign(ctx(blank), {
    settings: { ...defaults, hand: 'left' },
    drawing: manualDrawing('en slinga', []),
    seed: 436,
  });
it('lets an AI or manual curve be edited after saving, moving, mirroring and rotating', () => {
  let p = reopen(wave().p);
  const id = p.layers[0].id;
  p = alter(p, id, { rotation: 1, flip: true, pair: true, x: p.layers[0].x + 1.45 });
  const layer = p.layers[0];
  const spec = readPattern(layer);
  const next = editPattern(p, id, {
    ...spec,
    part: { ...spec.part, turns: 5 },
    layout: { rows: 2, rowStep: 7 },
  });
  expect(next.layer).toMatchObject({
    id,
    rotation: 1,
    flip: true,
    pair: true,
    pattern: { part: { kind: 'flow', turns: 5 } },
  });
  expect(next.layer.dots).not.toEqual(layer.dots);
  expect(next.scene.errors).toEqual([]);
  expect(assemble(reopen(next.p)).dots).toEqual(next.scene.dots);
  expect(productionPlan(next.p).errors).toEqual([]);
  expect(() => editPattern(alter(p, id, { locked: true }), id, spec)).toThrow(/låst/);
});

it('keeps lasso boundaries and voids when re-editing a field', () => {
  const trace = [
    { x: -160, y: 500 },
    { x: -60, y: 500 },
    { x: -65, y: 620 },
    { x: -120, y: 600 },
  ];
  const design = createDesign(ctx(blank), {
    settings: { ...defaults, target: 'lasso' },
    trace,
    seed: 123,
    drawing: {
      title: 'Hål',
      palette: ['#efefef'],
      parts: [
        { ...parametric('field'), w: 100, h: 100 },
        { ...parametric('void'), w: 40, h: 40 },
      ],
    },
  });
  const before = reopen(design.p);
  const layer = before.layers[0];
  const spec = readPattern(layer);
  const result = editPattern(before, layer.id, { ...spec, extra: 3 });
  expect(result.count).toBeGreaterThan(25);
  expect(result.count).toBeLessThan(design.count);
  for (const d of result.scene.dots) {
    expect(Math.hypot(d.x + 110, d.y - 560)).toBeGreaterThan(17);
    expect(d.x).toBeGreaterThan(-160 + (d.y - 500) * 0.4);
  }
});

it('revises a closed vinyl shape without producing new stones or moving the other layer', () => {
  const d = createDesign(ctx(blank), {
    settings: { ...defaults, material: 'vinyl', hand: 'left' },
    drawing: manualDrawing('en stjärna', []),
    seed: 43,
  });
  const p = reopen(d.p);
  const l = p.layers[0];
  const spec = readPattern(l);
  const next = editPattern(p, l.id, { ...spec, part: { ...spec.part, turns: 7 } });
  expect(next.layer.rings).not.toEqual(l.rings);
  expect(next.scene.dots).toEqual([]);
  expect(productionPlan(reopen(next.p)).errors).toEqual([]);
});

it('preserves an original geometry when a Crystal proposal only changes ink', () => {
  const q = wave();
  const other = createDesign(ctx(blank), {
    drawing: manualDrawing('en slinga', ['#ff3300']),
    settings: { ...defaults, hand: 'left' },
    keep: q.positions,
    seed: 1123,
  });
  expect(reopen(other.p).layers[0].pattern).toEqual(q.added[0].pattern);
  expect(other.added[0].color).toBe('#ff3300');
});

it('rejects malformed metadata, while old fixed dots still reopen', () => {
  const d = wave().p;
  const l = d.layers[0];
  for (const next of [
    { sizes: ['__proto__'] },
    { frame: { ...l.pattern!.frame, guide: [null, null] } },
    { part: { kind: '<bad>' } },
    { layout: { rows: 500 } },
    { mask: [{ x: 0 }] },
    { budget: 9999999 },
    { frame: { w: 12, h: 20, x: 0, y: 0, guide: 'http://' } },
  ])
    expect(() =>
      reopen(alter(d, l.id, { pattern: { ...l.pattern!, ...next } as typeof l.pattern }))
    ).toThrow();
  const plain = alter(d, l.id, { pattern: undefined });
  expect(reopen(plain)).toEqual(plain);
});

it('creates a reusable mixed radial design and safely regenerates around a locked obstacle', () => {
  const preset = {
    ...sample('radial'),
    sizes: ['SS6', 'SS10', 'SS16'],
    layout: { ringStep: 7, centreStone: true },
  };
  const p = buildPattern(ctx(blank), preset).p;
  const l = p.layers[0],
    spec = readPattern(l);
  expect(new Set(l.dots!.map((d) => d.ss)).size).toBe(3);
  expect(savedSamples(JSON.stringify([{ name: 'Favorit', sample: preset }]))).toEqual([
    { name: 'Favorit', sample: preset },
  ]);
  expect(savedSamples('[{"sample":{"sizes":["SS4"]},"name":"bad"}]')).toEqual([]);
  const locked = layerBase('dots', 'Lås', {
    x: l.x + 7,
    y: l.y,
    width: holes.SS6,
    dots: [{ x: 0, y: 0, d: holes.SS6, ss: 'SS6', color: '#ecf3ff' }],
    locked: true,
  });
  const prev = add(p, [locked]);
  const result = editPattern(prev, l.id, { ...spec, part: { ...spec.part, turns: 5 } });
  expect(result.p.layers.at(-1)).toEqual(prev.layers.at(-1));
  expect(result.scene.errors).toEqual([]);
  expect(productionPlan(reopen(result.p)).errors).toEqual([]);
});

it('honours a new manual guide and never hides the old selected layer for that guide', () => {
  const region = [
    { x: -100, y: 510 },
    { x: -101, y: 580 },
    { x: -92, y: 690 },
  ];
  const d = buildPattern({ ...ctx(blank), region }, sample('flow'), { target: 'sketch' });
  expect(d.scene.dots.length).toBeGreaterThan(10);
  expect(d.added[0].pattern!.frame.guide).toHaveLength(3);
  const r = buildPattern({ ...ctx(blank), region: [...region, { x: -70, y: 510 }] }, sample('scatter'), {
    target: 'lasso',
  });
  expect(r.added[0].pattern!.boundary).toHaveLength(4);
});

it('uses the chosen ring centre without silently clamping it to an automatic shape box', () => {
  const ring = sample('radial');
  ring.part = { ...ring.part, x: 24, turns: 2 };
  const tee = { ...blank, garment: { ...blank.garment, model: 'tee' } };
  const q = buildPattern(ctx(tee), ring);
  const first = q.added[0].pattern!;
  expect(first.part.x).toBe(24);
  const faded = buildPattern(ctx(tee), { ...ring, fade: 'radial' });
  expect(faded.count).toBeLessThan(q.count);
});
it('keeps repeatable leopard marks compact on a tall leg', () => {
  const q = buildPattern(ctx(blank), sample('leopard'));
  for (const l of q.added) {
    const { frame, part } = l.pattern!;
    expect((frame.h * part.h) / (frame.w * part.w)).toBeLessThanOrEqual(1.6);
    expect(part.points).toHaveLength(9);
    expect(part.count).toBe(4);
  }
});
