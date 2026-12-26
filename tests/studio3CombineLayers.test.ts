import { describe, expect, it } from 'vitest';
import { combineLayers } from '../app/studio3/layout/combine';
import { add, createProject, layerBase, parseProject, shape, type Layer } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { exportTrial } from '../app/studio3/export';
import { outlineArea } from '../src/lib/rhinestone-engine/combine/outlineBoolean';

const square = (x: number, options: Partial<Layer> = {}) =>
  layerBase('shape', 'Kvadrat', {
    width: 60,
    x,
    y: 250,
    rings: [shape('square')],
    style: 'hex',
    ...options,
  });
const make = (...layers: Layer[]) =>
  add(
    { ...createProject(), garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' }, layers: [] },
    layers
  );
const ids = ['l2', 'l1'];

describe('Kombinera lager i Studio 3', () => {
  it.each([0, 90, 180, 270])('includes both edges of a mask at %d degrees', (rotation) => {
    const p = make(line([-40, -30, -20, 0, 20, 30, 40]), square(0, { rotation }));
    const result = (mode: 'mask' | 'punch') => assemble(combineLayers(p, ids, mode).p).dots.map((d) => d.x);
    expect(result('mask')).toEqual([-30, -20, 0, 20, 30]);
    expect(result('punch')).toEqual([-40, 40]);
  });
  const line = (xs: number[], opts: Partial<Layer> = {}) =>
    layerBase('dots', 'Bild', {
      x: 0,
      y: 250,
      width: Math.max(...xs) - Math.min(...xs) + 2.4,
      dots: xs.map((x) => ({ x, y: 0, d: 2.4, ss: 'SS6', color: '#ad65c7' })),
      ...opts,
    });
  it('stencils transformed stone positions with a shape or a vinyl mask', () => {
    for (const material of ['vinyl', 'stone'] as const) {
      const original = make(line([-40, -15, 0, 15, 40]), square(0, { rotation: 90, material }));
      for (const mode of ['mask', 'punch'] as const) {
        const { p } = combineLayers(original, ids, mode);
        const s = assemble(parseProject(JSON.stringify(p)));
        expect(s.errors).toEqual([]);
        expect(s.dots.map((d) => d.x)).toEqual(mode === 'mask' ? [-15, 0, 15] : [-40, 40]);
        expect(s.dots.every((d) => d.y === 250 && d.d === 2.4 && d.color === '#ad65c7')).toBe(true);
        expect(p.layers.map((l) => !!l.hidden)).toEqual([true, true, false]);
      }
    }
  });
  it('respects mask holes, mirror pairs, position and manual clearance on images', () => {
    const a = line([-40, -15, 0, 15, 40]);
    const b = line([-6, 6], { x: 20, pair: true });
    const original = make(a, b);
    const kept = (mm: number) => assemble(combineLayers(original, ids, 'mask', mm).p).dots.map((d) => d.x);
    expect(kept(0)).toEqual([-15, 15]);
    expect(kept(12)).toEqual([-40, -15, 0, 15, 40]);
    const mask = square(0, {
      rings: [shape('square'), shape('square').map(({ x, y }) => ({ x: x / 4, y: y / 4 }))],
    });
    expect(assemble(combineLayers(make(a, mask), ids, 'mask').p).dots.map((d) => d.x)).toEqual([-15, 15]);
    expect(() => combineLayers(original, ids, 'punch', 12)).toThrow(/tom/);
    expect(() => combineLayers(original, ids, 'mask', -1)).toThrow();
    expect(() => combineLayers(original, ids, 'mask', Number.NaN)).toThrow();
    expect(() => combineLayers(make(a, b, b), [...ids, 'l3'], 'mask')).toThrow();
    expect(() => combineLayers(make(line([0, 0.1]), square(0)), ids, 'mask')).toThrow();
  });
  it.each(['stone', 'vinyl'] as const)(
    'separates the two remainders and common piece on %s layers',
    (material) => {
      const source = make(
        square(-15, { material, color: '#aaaaaa' }),
        square(15, { material, color: '#112233' })
      );
      const { p, id } = combineLayers(source, ids, 'slice');
      const restored = parseProject(JSON.stringify(p));
      const pieces = restored.layers.filter((l) => !l.hidden);
      expect(pieces).toHaveLength(3);
      expect(pieces.map((l) => outlineArea(l.rings!))).toEqual([1800, 1800, 1800]);
      expect(pieces.map((l) => l.x)).toEqual([-35, 0, 35]);
      expect(pieces.map((l) => l.color)).toEqual(['#aaaaaa', '#aaaaaa', '#112233']);
      expect(pieces[1].id).toBe(id);
      expect(assemble(restored).errors).toEqual([]);
      expect(
        exportTrial(restored).some((f) => f.name.includes(material === 'stone' ? '/strass/' : '/vinyl/'))
      ).toBe(true);
    }
  );
  it('slices nested outlines, rejects empty, locked, protected and overflowing results', () => {
    const source = make(square(0), square(0, { width: 30 }));
    expect(combineLayers(source, ids, 'slice').p.layers.filter((l) => !l.hidden)).toHaveLength(2);
    for (const invalid of [
      make(square(0), square(70)),
      make(square(0), square(0)),
      make(square(0), square(10, { locked: true })),
      make(square(-500), square(-470)),
      make(square(0), square(10, { protection: { seams: true, pockets: true, mm: 4 } })),
    ])
      expect(() => combineLayers(invalid, ids, 'slice')).toThrow();
    expect(() => combineLayers(make(square(0), square(-10), square(10)), [...ids, 'l3'], 'slice')).toThrow();
  });
  it.each([
    ['unite', 5400, 0],
    ['intersect', 1800, 0],
    ['subtract', 1800, -30],
    ['exclude', 3600, 0],
  ] as const)(
    '%s uses project stacking order in real coordinates, retains editable originals',
    (mode, area, x) => {
      const original = make(
        square(-15, { rotation: 90, color: '#c8ddee' }),
        square(15, { flip: true }),
        square(0, { side: 'front' })
      );
      const snapshot = JSON.stringify(original);
      const { p, id } = combineLayers(original, ids, mode);
      expect(JSON.stringify(original)).toBe(snapshot);
      const reopened = parseProject(JSON.stringify(p));
      expect(reopened.layers.map((l) => l.hidden)).toEqual([true, true, false, false]);
      const merged = reopened.layers.find((l) => l.id === id)!;
      expect(merged).toMatchObject({ x, y: 250, color: '#c8ddee', style: 'hex', flip: false, rotation: 0 });
      expect(outlineArea(merged.rings!)).toBeCloseTo(area);
      expect(assemble(reopened).errors).toEqual([]);
      expect(exportTrial(reopened).some((f) => f.name.includes('/strass/'))).toBe(true);
    }
  );

  it('preserves vinyl counters and world-space mirrored copies', () => {
    const { p } = combineLayers(
      make(
        square(-65, { material: 'vinyl', pair: true }),
        square(-65, { width: 20, material: 'vinyl', pair: true })
      ),
      ids,
      'subtract'
    );
    const scene = assemble(p);
    expect(scene.errors).toEqual([]);
    expect(scene.vinyl).toHaveLength(1);
    expect(outlineArea(scene.vinyl[0].rings)).toBeCloseTo(6400);
    expect(exportTrial(p).filter((f) => f.name.includes('/vinyl/'))).toHaveLength(1);
  });

  it('flattens without moving or changing any stone and keeps preflight active', () => {
    const source = make(square(-55, { rotation: 14, color: '#7788ff' }), square(55, { ss: 'SS10' }));
    const { p } = combineLayers(source, ids, 'flatten');
    const scene = assemble(p);
    const snapshot = (s: ReturnType<typeof assemble>) =>
      s.dots.map((d) => [d.x.toFixed(5), d.y.toFixed(5), d.ss, d.d, d.color]);
    expect(snapshot(scene)).toEqual(snapshot(assemble(source)));
    expect(scene.errors).toEqual([]);
    expect(() => combineLayers(make(square(0), square(0)), ids, 'flatten')).toThrow(/tätt/);
  });

  it('guards locks, hidden/sided layers, unsupported types and empty output', () => {
    for (const invalid of [
      { locked: true },
      { hidden: true },
      { side: 'front' as const },
      { material: 'vinyl' as const },
    ])
      expect(() => combineLayers(make(square(0), square(0, invalid)), ids, 'unite')).toThrow();
    expect(() => combineLayers(make(square(0), square(90)), ids, 'intersect')).toThrow(/tom/);
    expect(() => combineLayers(make(square(0), square(0)), ids, 'subtract')).toThrow(/tom/);
    expect(() => combineLayers(make(square(0), square(0)), ['l1', 'l1'], 'unite')).toThrow();
    expect(() => combineLayers(make(square(0), square(0, { kind: 'stroke' })), ids, 'unite')).toThrow(/form/);
  });
});
