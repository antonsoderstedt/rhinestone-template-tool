import { expect, it } from 'vitest';
import { add, createProject, layerBase, shape, type Layer } from '../app/studio3/project';
import { productionPlan, seriesFiles, type Mat } from '../app/studio3/export';
import { exportSheets } from '../studio2/studio3Cut';
const packed: Mat = { height: 290, pad: 5, pack: true, together: {} };
const mark = (x: number, y = 250, side: 'front' | 'back' = 'back') =>
  layerBase('dots', 'Stenar ' + x, {
    x,
    y,
    side,
    width: 12.54,
    dots: [-5, 5].map((x) => ({ x, y: 0, d: 2.54, ss: 'SS6', color: '#0099ff' })),
  });
const project = (...layers: Layer[]) =>
  add(
    { ...createProject(), layers: [], garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' } },
    layers
  );

it('keeps layouts unchanged by default and reverses each packed translation including custom trial diameters', () => {
  const p = project(mark(-180), mark(180), mark(0, 320, 'front'));
  const copy = structuredClone(p);
  const standard = productionPlan(p);
  expect(standard.errors).toEqual([]);
  expect(standard.sheets).toHaveLength(3);
  const plan = productionPlan(p, { SS6: 2.59 }, packed);
  expect(plan.errors).toEqual([]);
  expect(plan.sheets).toHaveLength(2);
  expect(plan.stock).toEqual(standard.stock);
  const sheet = plan.sheets.find((x) => x.side === 'back')!;
  expect(sheet.transfers?.map((t) => t.x)).toEqual([-180, 180]);
  const svg = plan.files.find((f) => f.name === sheet.name)!.data;
  expect(svg).toContain('uncalibrated-override');
  expect(svg).not.toMatch(/<(path|rect|image|use|polygon|line|polyline|ellipse)\b/);
  const left = Number(svg.match(/viewBox="([^ ]+)/)![1]);
  const centers = Array.from(svg.matchAll(/ cx="([^"]+)"/g), (m) => Number(m[1]) - left);
  expect(centers).toHaveLength(4);
  for (const t of sheet.transfers!) {
    expect(t.w).toBeCloseTo(12.59);
    expect(centers.filter((x) => Math.abs(x - t.cutX) < 6).map((x) => Math.round(x - t.cutX + t.x))).toEqual([
      t.x - 5,
      t.x + 5,
    ]);
  }
  const guide = JSON.parse(plan.files.find((f) => f.name === 'Bak/guide/placering-mm.json')!.data);
  expect(guide.sheets[0].transfers).toEqual(sheet.transfers);
  expect(plan.files.find((f) => f.name === 'LAS-MIG.txt')!.data).toContain('Dela');
  expect(p).toEqual(copy);
});

it('attaches manual units and respects existing groups, refusing oversized transfers and partial exports', () => {
  const p = project(mark(-180), mark(180), mark(0, 320, 'front'));
  const blocked = productionPlan(p, {}, { ...packed, together: { 'back/l1': 1, 'back/l2': 1 } });
  expect(blocked.files).toEqual([]);
  expect(blocked.sheets).toEqual([]);
  expect(blocked.errors.join(' ')).toContain('grupp');
  p.layers[0].group = p.layers[1].group = 'g1';
  expect(productionPlan(p, {}, packed).files).toEqual([]);
  const joined = project(mark(-10), mark(50), mark(190));
  const sheet = productionPlan(joined, {}, { ...packed, together: { 'back/l1': 1, 'back/l2': 1 } }).sheets[0];
  expect(sheet.transfers?.map((t) => t.ids)).toEqual([['l1', 'l2'], ['l3']]);
  expect(sheet.transfers?.[0].w).toBeCloseTo(72.54);
});

it('reuses the verified planner for long mats, preserves padding and rejects invalid packing or original collisions', () => {
  const points = [0, 335].map((y) => ({ id: String(y), x: 0, y, ss: 'SS6', d: 2.54, color: '#ffffff' }));
  expect(exportSheets(points).files).toHaveLength(2);
  const long = exportSheets(points, { height: 590, pad: 8 });
  expect(long.files).toHaveLength(1);
  expect(long.files[0].svg).toContain('height="353.54mm"');
  expect(exportSheets(points, { height: 290, pad: 8, groups: ['a'] }).files).toEqual([]);
  expect(
    exportSheets(
      points.map((p) => ({ ...p, y: 0 })),
      { height: 290, pad: 8, groups: ['a', 'b'] }
    ).files
  ).toEqual([]);
  expect(exportSheets(points, { height: 290, pad: 0 }).files).toEqual([]);
});

it('duplicates verified cut files only when requested, respecting reusable flock, guides and a bounded archive', () => {
  const p = project(
    mark(-50),
    layerBase('shape', 'Folie', { material: 'vinyl', x: 60, y: 260, width: 50, rings: [shape('bolt')] })
  );
  const plan = productionPlan(p);
  expect(seriesFiles(plan, 1, true)).toEqual(plan.files);
  const files = seriesFiles(plan, 3, true);
  expect(files.filter((f) => f.name.includes('/vinyl/'))).toHaveLength(3);
  expect(files.filter((f) => f.name.includes('/strass/'))).toHaveLength(1);
  expect(files.filter((f) => f.name.includes('placering-mm'))).toHaveLength(1);
  expect(new Set(files.map((f) => f.name)).size).toBe(files.length);
  const all = seriesFiles(plan, 3, false);
  expect(all.filter((f) => f.name.includes('/strass/'))).toHaveLength(3);
  expect(new Set(all.filter((f) => f.name.includes('/strass/')).map((f) => f.data)).size).toBe(1);
  expect(() => seriesFiles(plan, 0, false)).toThrow();
  expect(() => seriesFiles(productionPlan(project(mark(1900))), 2, false)).toThrow();
});

it('only detaches free mirror pairs on explicit request, preserving both copies and both layer locks', () => {
  const p = project({ ...mark(-180), pair: true });
  expect(productionPlan(p, {}, packed).files).toEqual([]);
  const free = { ...packed, splitPairs: true };
  const result = productionPlan(p, {}, free);
  expect(result.errors).toEqual([]);
  expect(result.sheets[0].transfers?.map((t) => t.x)).toEqual([-180, 180]);
  expect(productionPlan(p, {}, { ...free, together: { 'back/l1': 1 } }).files).toEqual([]);
  p.layers[0].group = 'g2';
  expect(productionPlan(p, {}, free).files).toEqual([]);
  const example = productionPlan(createProject(), {}, free);
  expect(example.errors).toEqual([]);
  expect(example.sheets.some((s) => s.transfers)).toBe(true);
});
