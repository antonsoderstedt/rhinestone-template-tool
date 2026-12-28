import { expect, it } from 'vitest';
import {
  createProject,
  layerBase,
  add,
  shape,
  parseProject,
  moveToModel,
  holes,
} from '../app/studio3/project';
import { defaultMat, productionPlan } from '../app/studio3/export';
import { registrationKit } from '../app/studio3/registration/kit';
import { makeCollection } from '../app/studio3/production/collection';
import { outlineVinyl } from '../app/studio3/scene';

const shirt = { ...createProject().garment, model: 'tee', size: 'M', side: 'front' as const };
const targets = [
  { model: 'tee', size: 'XL' },
  { model: 'hoodie', size: 'M' },
];
const grouped = () => {
  const p = add(
    { ...createProject(), garment: shirt, layers: [] },
    [-90, -55].map((x, i) =>
      layerBase('shape', 'Dekor ' + i, {
        side: 'front',
        x,
        y: 220,
        width: 20,
        material: i ? 'vinyl' : 'stone',
        rings: [shape('square')],
      }),
    ),
  );
  p.layers.forEach((l) => (l.group = 'g1'));
  return p;
};

it.each(['auto', 'relative', 'exact'] as const)(
  'F04 keeps a registered group in each checked %s copy',
  async (mode) => {
    const original = grouped();
    const rows = await makeCollection(original, targets, mode, new AbortController().signal);
    for (const row of rows) {
      expect(row.error).toBeUndefined();
      const project = parseProject(JSON.stringify(row.project));
      const plan = productionPlan(project);
      expect(plan.errors).toEqual([]);
      const [a, b] = plan.sides[0].placements;
      expect(b.x - a.x).toBeCloseTo(35, 2);
      expect(b.y - a.y).toBeCloseTo(0, 2);
    }
  },
);

it('F04 transfers one anchor for hidden, locked and paired work spanning two zones', () => {
  for (const patch of [{}, { locked: true }, { hidden: true }, { pair: true }]) {
    const p = grouped();
    Object.assign(p.layers[1], patch, { x: 110, y: 253 });
    const next = moveToModel(p, { ...shirt, model: 'hoodie' });
    const [a, b] = parseProject(JSON.stringify(next)).layers;
    expect(b.x - a.x).toBeCloseTo(200, 2);
    expect(b.y - a.y).toBeCloseTo(33, 2);
    if (b.locked) expect(next.layers).toEqual(p.layers);
    if (b.pair) expect(-b.x - a.x).toBeCloseTo(-20, 2);
  }
});

const longLine = () =>
  add(
    { ...createProject(), garment: { ...createProject().garment, model: 'boxy', size: 'XL' }, layers: [] },
    [
      layerBase('dots', 'Linje', {
        x: 0,
        y: 350,
        width: 2.54,
        dots: Array.from({ length: 41 }, (_, i) => ({
          x: 0,
          y: -180 + i * 9,
          d: 2.54,
          ss: 'SS6',
          color: '#ff0000',
        })),
      }),
      layerBase('shape', 'HTV', { x: 45, y: 260, width: 32, material: 'vinyl', rings: [shape('square')] }),
    ],
  );

it.each([290, 590] as const)(
  'F05 measures the physical margins and reassembles each centre at mat height %i',
  (height) => {
    const p = longLine(),
      mat = { ...defaultMat, height };
    const kit = registrationKit(p, {}, mat);
    expect(kit.errors).toEqual([]);
    const face = kit.faces[0];
    const sheets = face.sheets.filter((s) => s.material === 'flock');
    expect(sheets.map((s) => s.count).sort()).toEqual(height === 290 ? [20, 21] : [41]);
    expect(sheets.map((s) => s.h).sort()).toEqual(height === 290 ? [183.54, 192.54] : [372.54]);
    const actual = sheets
      .flatMap((sheet) => {
        const svg = kit.files.find((f) => f.name === sheet.name)!.data;
        const [left, top, w, h] = /viewBox="([^"]+)"/.exec(svg)![1].split(' ').map(Number);
        expect(w).toBeLessThanOrEqual(290);
        expect(h).toBeLessThanOrEqual(height);
        return [...svg.matchAll(/cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)].map(([, x, y, r]) => ({
          x: sheet.x - w / 2 + Number(x) - left,
          y: sheet.y - h / 2 + Number(y) - top,
          d: 2 * Number(r),
        }));
      })
      .sort((a, b) => a.y - b.y);
    expect(actual).toHaveLength(41);
    for (const [i, expected] of [...face.dots].sort((a, b) => a.y - b.y).entries()) {
      expect(actual[i].x).toBeCloseTo(expected.x, 2);
      expect(actual[i].y).toBeCloseTo(expected.y, 2);
      expect(actual[i].d).toBeCloseTo(expected.d, 3);
    }
  },
);

it('F05 refuses invalid mats, unsupported diameters and collisions in registration', () => {
  expect(registrationKit(longLine(), {}, { ...defaultMat, height: 420 as 290 }).files).toEqual([]);
  expect(registrationKit(longLine(), { SS6: 9 }).files).toEqual([]);
  const p = longLine();
  p.layers[1].x = 0;
  expect(registrationKit(p).files).toEqual([]);
});

it.each(['SS8', 'SS12'])('traces and exports a trial in %s with its actual profile diameter', (ss) => {
  const p = grouped();
  p.layers.shift();
  const { project, count } = outlineVinyl(p, p.layers[0].id, ss, 1);
  const kit = registrationKit(parseProject(JSON.stringify(project)));
  expect(kit.errors).toEqual([]);
  expect(kit.faces[0].dots).toHaveLength(count);
  expect(kit.faces[0].dots.every((d) => d.ss === ss && d.d === holes[ss])).toBe(true);
  expect(kit.faces[0].sheets.find((s) => s.ss === ss)?.count).toBe(count);
});
