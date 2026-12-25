import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { archive, calibrationSample, exportTrial, productionPlan } from '../app/studio3/export';
import { add, createProject, holes, layerBase, profile, shape, type Layer, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';

function project(...layers: Layer[]): Project {
  return add(
    { ...createProject(), garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' }, layers: [] },
    layers
  );
}
function mark(options: Partial<Layer> = {}, step = 10) {
  return layerBase('dots', 'Tre stenar', {
    x: -52, y: 220, width: 2 * step + holes.SS6, side: 'front',
    dots: [-step, 0, step].map((x, i) =>
      ({ x, y: 0, color: i === 1 ? '#aa00cc' : '#AA00Cc', d: holes.SS6, ss: 'SS6' })),
    ...options,
  });
}
function foil(options: Partial<Layer> = {}) {
  return layerBase('shape', 'Folie', {
    material: 'vinyl', x: 15, y: 300, rings: [shape('bolt')], color: '#ff2357', width: 55, ...options,
  });
}

describe('Studio 3 production overview', () => {
  it('accounts for both sides by stock and reads the actual transfer dimensions from verified sheets', () => {
    const p = project(mark({ pair: true, rotation: 90 }), mark({ side: 'back' }), mark({ hidden: true }), foil());
    const original = structuredClone(p);
    const plan = productionPlan(p);
    expect(plan.errors).toEqual([]);
    expect(plan.sides.map(s => [s.side, s.stoneCount, s.vinylCount])).toEqual([['front', 6, 0], ['back', 3, 1]]);
    expect(plan.stock).toEqual([{ ss: 'SS6', color: '#aa00cc', count: 9 }]);
    expect(plan.sheets).toHaveLength(3);
    expect(plan.sheets.reduce((s, row) => s + row.count, 0)).toBe(10);
    const zip = unzipSync(archive(plan.files));
    for (const row of plan.sheets) {
      const svg = strFromU8(zip[row.name]);
      expect(svg).toContain('width="' + row.w + 'mm"');
      expect(svg).toContain('height="' + row.h + 'mm"');
      expect(svg.match(row.material === 'flock' ? /<circle\b/g : /<path\b/g)).toHaveLength(row.count);
    }
    const vinyl = plan.sheets.find(s => s.material === 'vinyl');
    const {face} = assemble(p);
    expect(vinyl).toMatchObject({ side: 'back', x: 15, w: 57 });
    expect(vinyl!.y).toBeCloseTo(300 - (face.y - face.h/2), 5);
    const front = plan.sides[0].placements;
    expect(front).toHaveLength(2);
    expect(front[0].x).toBeCloseTo(-52);
    expect(front[1].x).toBeCloseTo(52);
    expect(front[0].w).toBeCloseTo(2.54);
    expect(front[1].h).toBeCloseTo(22.54);
    expect(JSON.parse(strFromU8(zip['Fram/guide/placering-mm.json'])).placements).toEqual(front);
    expect(strFromU8(zip['LAS-MIG.txt'])).toContain('PROV');
    expect(plan.files).toEqual(exportTrial(p));
    expect(p).toEqual(original);
  });

  it('reports all failing sides with actionable layers and never offers partial files or partial sheets', () => {
    const both = project(mark({ x: -1200 }), foil({ x: 1200 }));
    const plan = productionPlan(both);
    expect(plan.sides.map(s => s.issueIds)).toEqual([['l1'], ['l2']]);
    expect(plan.errors).toHaveLength(2);
    expect(plan.errors.join(' ')).toMatch(/Fram.*Bak/);
    const big = project(mark(), foil({ rings: [shape('square')], width: 300, y: 330 }));
    const oversized = productionPlan(big);
    expect(oversized.sides[1].issueIds).toEqual(['l2']);
    expect(oversized.errors.join(' ')).toMatch(/Vinylmotivet/);
    for (const fixture of [both, big, project(), project(mark({ hidden: true })), { ...big, name: 'x'.repeat(73) }]) {
      const batch = productionPlan(fixture);
      expect(batch.files).toEqual([]);
      expect(batch.sheets).toEqual([]);
      expect(batch.errors.length).toBeGreaterThan(0);
      expect(() => exportTrial(fixture)).toThrow();
    }
  });

  it('generates a separate verified 15-hole sample per material size, without approval', () => {
    for (const preset of profile.holePresets!) {
      const sample = calibrationSample(preset.stoneSize);
      expect(sample.values).toEqual(preset.calibrationValuesMm);
      expect(sample.data).toContain('uncalibrated-override');
      expect(sample.data.match(/<circle\b/g)).toHaveLength(15);
      expect(sample.data).not.toMatch(/<(text|path|image|rect|use)\b/);
      for (const d of sample.values) expect(sample.data.split('data-hole-diameter-mm="' + d + '"')).toHaveLength(4);
    }
    expect(() => calibrationSample('SS999')).toThrow();
  });

  it('applies a selected trial value only for this export and rechecks contacts without changing positions', () => {
    const p = project(mark({ pair: true, rotation: 30 }), mark({ side: 'back' }));
    const original = structuredClone(p);
    const plan = productionPlan(p, { SS6: 2.64 });
    expect(plan.errors).toEqual([]);
    for (const side of plan.sides) {
      const scene = assemble({ ...p, garment: { ...p.garment, side: side.side } });
      const svg = plan.files.find(f => f.name === plan.sheets.find(row => row.side === side.side)!.name)!.data;
      const points = Array.from(svg.matchAll(/ cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g));
      expect(points).toHaveLength(scene.dots.length);
      for (const [, x, y, r] of points) {
        expect(+r).toBeCloseTo(1.32);
        expect(scene.dots.some(d => Math.hypot(+x - d.x, +y - d.y) < 1e-6)).toBe(true);
      }
      expect(svg).toContain('uncalibrated-override');
    }
    const tight = project(mark({}, 3.08));
    expect(productionPlan(tight).errors).toEqual([]);
    expect(productionPlan(tight, { SS6: 2.64 }).files).toHaveLength(0);
    expect(productionPlan(p, { SS6: 0 }).errors.length).toBeGreaterThan(0);
    expect(productionPlan(p, { SS6: 2.57 }).files).toEqual([]);
    expect(p).toEqual(original);
    expect(exportTrial(p).some(f => f.data.includes('r="1.32"'))).toBe(false);
  });
});

it('checks filled artwork under vinyl by physical position when intermediate IDs have holes', () => {
  const p = project(
    foil({ x: 0, y: 240, width: 160, rings: [shape('square')] }),
    layerBase('fabric', 'Strass', { x: 0, y: 250, ss: 'SS6', style: 'hex', limit: 400 })
  );
  const before = productionPlan(p);
  expect(before.errors).toEqual([]);
  const calibrated = productionPlan(p, { SS6: 2.54 });
  expect(calibrated.errors).toEqual([]);
  expect(calibrated.stock).toEqual(before.stock);
  expect(calibrated.sheets).toEqual(before.sheets);
  expect(calibrated.sides[1].stoneCount).toBeGreaterThan(0);
});
