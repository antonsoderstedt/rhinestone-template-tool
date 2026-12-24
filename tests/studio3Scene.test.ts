import { describe, it, expect } from 'vitest';
import {
  createProject,
  add,
  layerBase,
  alter,
  centered,
  shape,
  holes,
  type Project,
} from '../app/studio3/project';
import { assemble, reduceConflicts, describePoints, toStoneLayer } from '../app/studio3/scene';
import { exportTrial } from '../app/studio3/export';
const p = createProject();
describe('Studio 3 • physical scene', () => {
  it('makes the pocket pair, each represented once, in millimetres', () => {
    const s = assemble(p);
    expect(s.errors).toEqual([]);
    expect(s.issueIds.size).toBe(0);
    expect(s.dots.length).toBeGreaterThan(140);
    expect(s.dots.every((d) => d.d === holes.SS6)).toBe(true);
    const baked = toStoneLayer(s.entries[0]);
    expect(baked.pair).toBe(true);
    const replay = assemble({ ...p, layers: [baked] });
    expect(replay.dots.length).toBe(s.entries[0].dots.length);
    expect(replay.errors).toEqual([]);
    expect(describePoints(s.dots).reduce((a, r) => a + r.count, 0)).toBe(s.dots.length);
    expect(s.dots.filter((d) => d.x < 0).length).toBe(s.dots.length / 2);
  });
  it('checks collisions across layers, hides and undoes without modifying the source', () => {
    const double = add(p, [p.layers[0]]);
    expect(assemble(double).issueIds.size).toBeGreaterThan(0);
    expect(assemble(alter(double, double.layers.at(-1)!.id, { hidden: true })).errors).toEqual([]);
    expect(assemble(reduceConflicts(double)).errors).toEqual([]);
    expect(assemble(reduceConflicts(double)).dots.length).toBe(assemble(p).dots.length);
    expect(double.layers).toHaveLength(5);
    expect(assemble(alter(p, 'l1', { x: -400 })).errors.length).toBeGreaterThan(0);
  });
  it('reflows rather than enlarges stones and keeps front isolated', () => {
    const a = assemble(p);
    const b = assemble(alter(p, 'l1', { width: 120 }));
    expect(b.dots.length).toBeGreaterThan(a.dots.length);
    expect(b.dots.every((d) => d.d === holes.SS6)).toBe(true);
    expect(assemble({ ...p, garment: { ...p.garment, side: 'front' } }).dots).toHaveLength(0);
  });
  it('creates mirrored foil alongside unmirrored trial holes with a common guide', () => {
    const foil = layerBase('shape', 'Blixt', {
      material: 'vinyl',
      x: -116,
      y: 455,
      width: 55,
      rings: centered([shape('bolt')], 55).rings,
    });
    const mixed = add(p, [foil]);
    const out = exportTrial(mixed);
    const holes = out.filter((f) => f.name.includes('strass/'));
    expect(holes.length).toBeGreaterThan(0);
    expect(
      holes
        .map((f) => f.data)
        .join('')
        .match(/<circle\b/g)
    ).toHaveLength(assemble(mixed).dots.length);
    const vinyl = out.find((f) => f.name.includes('vinyl/'))!.data;
    expect(vinyl).toContain('mm"');
    expect(vinyl).toContain('<path');
    expect(vinyl).not.toMatch(/<(image|use|circle|text)\b/);
    expect(out.some((f) => f.name.includes('placering'))).toBe(true);
    const collide: Project = add(p, [{ ...foil, y: 180 }]);
    expect(() => exportTrial(collide)).toThrow();
    expect(() => exportTrial(add(p, [p.layers[0]]))).toThrow();
  });
});
