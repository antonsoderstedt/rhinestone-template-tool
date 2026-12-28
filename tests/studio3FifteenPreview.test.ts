import { describe, it, expect } from 'vitest';
import { models, sizes, contains } from '../studio2/wardrobe';
import { ground, type Garment } from '../app/studio3/preview/ground';
import { fitFor, fromModel, mapPrint } from '../app/studio3/preview/fit';
import { protectedAreas, protects } from '../app/studio3/preview/mask';
import { frame } from '../app/studio3/preview/framing';
import { cameraBearing, inspectArea, lostDots, targetZones } from '../app/studio3/preview/inspection';
import { createProject, moveToModel, parseProject } from '../app/studio3/project';
import { productionPlan } from '../app/studio3/export';

describe('Studio 3 garment inspections', () => {
  it('checks both sides of every model and size, with complete 9-hole motifs and edge guards', () => {
    let sides = 0,
      zones = 0,
      guarded = 0,
      clear = 0;
    for (const [model, m] of Object.entries(models))
      for (const size of Object.keys(sizes(model)))
        for (const side of ['front', 'back'] as const) {
          const garment = { model, size, side, tone: m[4] };
          const { face } = ground(garment);
          const fit = fitFor(garment);
          const mask = protectedAreas(garment, { seams: true, pockets: true, mm: 8 });
          sides++;
          for (const { region, label } of targetZones(garment)) {
            zones++;
            const { x, y } = region;
            const where = [model, size, side, label].join(' ');
            const anchor = fromModel(mapPrint({ x, y }, fit), fit);
            expect(Math.hypot(anchor.x - x, anchor.y - y), where).toBeLessThan(1e-5);
            expect(
              [2.54, 5.283].every((d) => contains(face, x, y, d / 2)),
              where
            ).toBe(true);
            const motif = [-1, 0, 1].flatMap((dx) =>
              [-1, 0, 1].map((dy) => ({ x: x + dx * 4.2, y: y + dy * 4.2, d: 3.43 }))
            );
            expect(
              motif.every((p) => contains(face, p.x, p.y, p.d / 2)),
              where
            ).toBe(true);
            if (motif.some((p) => protects(mask, p))) guarded++;
            else clear++;
            const view = inspectArea(frame(garment), region, garment, 1.8, true, side);
            expect(Object.values(view).every(Number.isFinite), where).toBe(true);
            expect(view.zoom, where).toBeGreaterThanOrEqual(1);
          }
        }
    expect({ sides, zones }).toEqual({ sides: 504, zones: 4727 });
    expect(clear + guarded).toBe(zones);
    expect(clear).toBeGreaterThan(0);
    expect(guarded).toBeGreaterThan(0);
  }, 15000);

  it('combines flat and 3D omissions using original indices and no duplicate counts', () => {
    const dots = Array.from({ length: 7 }, (_, i) => ({ x: 20 * i, y: 50, d: 3, color: '#FFFFFF' }));
    const old = JSON.stringify(dots);
    const lost = lostDots(dots, [1, 5], [0, 2, 3, 4, 6], [1, 4]);
    expect(lost.indices).toEqual([1, 2, 5, 6]);
    expect(lost.region).toEqual({ x: 70, y: 50, w: 103, h: 3 });
    expect(lostDots(dots, [], [], [])).toEqual({ indices: [], region: null });
    expect(JSON.stringify(dots)).toEqual(old);
  });

  it.each(['front', 'back'] as const)('shows the same absolute bearings starting at %s', (start) => {
    expect([0, 90, 180, 270].map((b) => cameraBearing(start, b))).toEqual(
      start === 'front' ? [0, 90, -180, -90] : [-180, -90, 0, 90]
    );
    const g: Garment = { model: 'jeans', size: 'M', side: 'back', tone: '#245981' };
    const region = targetZones(g).find((z) => z.id === 'pL')!.region;
    const view = inspectArea(frame(g), region, g, 1.5, true, start);
    expect(view.zoom).toBeGreaterThan(1);
    expect(view.yaw).toBe(start === 'front' ? -180 : 0);
    expect(view.panX).toBeGreaterThan(0);
  });

  it('separates personal measurements and keeps the production SVG stable through optical changes', () => {
    const p = createProject();
    const base = { ...p.garment, label: { brand: 'Studio', name: 'Denim', size: 'M' } };
    const narrow = { ...base, measurement: { w: 450, h: 910 } };
    const broad = { ...base, measurement: { w: 515, h: 1000 } };
    expect(targetZones(narrow)).not.toEqual(targetZones(broad));
    const q = parseProject(JSON.stringify(moveToModel(p, { ...p.garment, model: 'hoodie' })));
    const files = () => productionPlan(q).files.filter((f) => f.name.endsWith('.svg'));
    const before = files();
    expect(before.length).toBeGreaterThan(0);
    for (const side of ['front', 'back'] as const) {
      const g = { ...q.garment, side };
      for (const { region } of targetZones(g)) inspectArea(frame(g), region, g, 390 / 844, true, 'back');
    }
    expect(files()).toEqual(before);
  });
});
