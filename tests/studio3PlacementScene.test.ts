import { describe, expect, it } from 'vitest';
import { exportTrial } from '../app/studio3/export';
import {
  add,
  commit,
  createProject,
  fills,
  historyOf,
  holes,
  layerBase,
  parseProject,
  past,
  shape,
  type Layer,
  type Project,
} from '../app/studio3/project';
import { assemble, outlineVinyl, renderLayer } from '../app/studio3/scene';

const square = (r: number) => shape('square').map(({ x, y }) => ({ x: x * r, y: y * r }));
const vinyl = layerBase('shape', 'Vinyl', {
  material: 'vinyl',
  rings: [square(40), square(16)],
  x: -75,
  y: 245,
  width: 80,
  rotation: 23,
  flip: true,
  pair: true,
});
function project(...layers: Layer[]): Project {
  return add(
    { ...createProject(), garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' }, layers: [] },
    layers,
  );
}
describe('Studio 3 placement and project round trip', () => {
  it('fits nine complete rings to a 60 mm SS6 circle with uniform angular spacing', () => {
    const disk = layerBase('shape', 'Cirkel', {
      rings: [shape('round')],
      y: 245,
      width: 60,
      style: 'rings',
      ss: 'SS6',
    });
    const scene = assemble(project(disk));
    expect(scene.errors).toEqual([]);
    const rings = new Map<number, number>();
    for (const p of scene.dots) {
      const r = +Math.hypot(p.x, p.y - 245).toFixed(6);
      rings.set(r, (rings.get(r) ?? 0) + 1);
      expect(r + p.d / 2).toBeLessThan(30);
    }
    expect([...rings.values()]).toEqual([1, 6, 13, 19, 26, 32, 39, 45, 52, 59]);
    expect(Math.max(...rings.keys()) + holes.SS6 / 2).toBeGreaterThan(29.98);
    expect(scene.dots).toHaveLength(292);
    expect(
      exportTrial(project(disk))
        .filter((f) => f.name.includes('strass/'))
        .flatMap((f) => f.data.match(/<circle\b/g) ?? []),
    ).toHaveLength(292);
  });
  it.each(['rings', 'spiral', 'infill', 'fadeRadial'])(
    'keeps %s deterministic after opening the project',
    (style) => {
      const p = project({ ...vinyl, material: 'stone', style, pair: false });
      expect(Object.hasOwn(fills, style)).toBe(true);
      const scene = assemble(p);
      expect(scene.errors).toEqual([]);
      expect(scene.dots.length).toBeGreaterThan(40);
      expect(assemble(parseProject(JSON.stringify(p))).dots).toEqual(scene.dots);
    },
  );
  it('keeps both colours and diameters in shape, all-over and separate templates', () => {
    const p = project({ ...vinyl, material: 'stone', style: 'infill', pair: false });
    const scene = assemble(p);
    const layer = p.layers[0];
    const fabric = renderLayer({ ...layer, kind: 'fabric', limit: 1250 }, scene.face, scene.dots);
    const key = (s: { ss: string; color: string }) => s.ss + ' ' + s.color;
    const expected = new Set(['SS6 ' + layer.color, 'SS10 ' + layer.accent]);
    expect(new Set(scene.dots.map(key))).toEqual(expected);
    expect(new Set(fabric.local.map(key))).toEqual(expected);
    const sheets = exportTrial(p).filter((f) => f.name.includes('strass/'));
    expect(sheets).toHaveLength(2);
    expect(sheets.flatMap((f) => f.data.match(/<circle\b/g) ?? [])).toHaveLength(scene.dots.length);
  });
});
describe('independent crystal contour on vinyl', () => {
  it('preserves counters, transforms, mirroring, undo, serialization and trial cuts', () => {
    const p = project(vinyl);
    const original = JSON.stringify(p);
    const result = outlineVinyl(p, 'l1', 'SS10', 1.2);
    expect(JSON.stringify(p)).toBe(original);
    expect(result.project.layers[0]).toBe(p.layers[0]);
    const contour = result.project.layers[1];
    expect(contour).toMatchObject({
      id: result.id,
      kind: 'shape',
      material: 'stone',
      rotation: 23,
      flip: true,
      pair: true,
      ss: 'SS10',
      style: 'contour',
    });
    const scene = assemble(parseProject(JSON.stringify(result.project)));
    expect(scene.errors).toEqual([]);
    expect(scene.vinyl).toHaveLength(2);
    expect(scene.dots).toHaveLength(result.count);
    expect(scene.dots.length).toBeGreaterThan(120);
    expect(scene.dots.every((s) => s.d === holes.SS10)).toBe(true);
    const dots = scene.entries[1].local;
    expect(dots.some((s) => Math.max(Math.abs(s.x), Math.abs(s.y)) < 16)).toBe(true);
    expect(
      dots.every((s) => {
        const r = Math.max(Math.abs(s.x), Math.abs(s.y));
        return r < 16
          ? 16 - r >= s.d / 2 + 1.2
          : Math.hypot(Math.max(0, Math.abs(s.x) - 40), Math.max(0, Math.abs(s.y) - 40)) >= s.d / 2 + 1.2;
      }),
    ).toBe(true);
    expect(scene.dots.slice(dots.length).map((d) => [d.x, d.y])).toEqual(
      scene.dots.slice(0, dots.length).map((d) => [-d.x, d.y]),
    );
    const files = exportTrial(result.project);
    expect(files.some((f) => f.name.includes('vinyl/'))).toBe(true);
    expect(files.some((f) => f.name.includes('strass/'))).toBe(true);
    expect(past(commit(historyOf(p), result.project)).present).toBe(p);
  });
  it('refuses locked, hidden, invalid, off-side or unsafe work without changing any layer', () => {
    for (const layer of [
      { ...vinyl, locked: true },
      { ...vinyl, hidden: true },
      { ...vinyl, side: 'front' } as Layer,
      { ...vinyl, x: 420 },
      { ...vinyl, material: 'stone' } as Layer,
    ]) {
      const p = project(layer);
      const original = JSON.stringify(p);
      expect(() => outlineVinyl(p, 'l1')).toThrow();
      expect(JSON.stringify(p)).toBe(original);
    }
    expect(() => outlineVinyl(project(vinyl), 'l1', 'SS42')).toThrow();
    expect(() => outlineVinyl(project(vinyl), 'l1', 'SS6', 0.02)).toThrow();
    expect(() =>
      outlineVinyl(project(vinyl, layerBase('fabric', 'Tyg', { style: 'hex', locked: true })), 'l1'),
    ).toThrow(/låst/i);
  });
  it('rejects a repeat when the existing stones occupy the contour', () => {
    const one = outlineVinyl(project(vinyl), 'l1');
    expect(() => outlineVinyl(one.project, 'l1')).toThrow(/tätt|krock|upptagen/i);
  });
});
